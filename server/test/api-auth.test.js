import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { sessionFingerprint } from '../src/infrastructure/session.js'
import { createHost, rawDb, useTestDatabase } from './helpers/db.js'
import { call, login, startServer } from './helpers/http.js'

await useTestDatabase('api-auth')
process.env.SESSION_SECRET = 'test-secret'
process.env.SUPER_LOGIN = 'root'
process.env.SUPER_PASSWORD = 'rootpass'

function forgeSession(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = crypto.createHmac('sha256', 'test-secret').update(data).digest('base64url')
  return `session=${data}.${sig}`
}

test('служебные адреса, защитные заголовки и неизвестные запросы', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server

  const health = await call(base, '/api/health')
  assert.equal(health.status, 200)
  assert.deepEqual(health.body, { ok: true })
  const prevVersion = process.env.APP_VERSION
  process.env.APP_VERSION = 'sha-test123'
  try {
    const versionedHealth = await call(base, '/api/health')
    assert.equal(versionedHealth.status, 200)
    assert.deepEqual(versionedHealth.body, { ok: true, version: 'sha-test123' })
  } finally {
    if (prevVersion === undefined) delete process.env.APP_VERSION
    else process.env.APP_VERSION = prevVersion
  }
  assert.equal(health.headers.get('x-powered-by'), null)
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(health.headers.get('x-frame-options'), 'DENY')
  assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  assert.equal(health.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()')
  assert.match(health.headers.get('content-security-policy'), /default-src 'self'/)

  const csrfBlocked = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'Sec-Fetch-Site': 'cross-site' },
    json: { login: 'root', password: 'wrong' },
  })
  assert.equal(csrfBlocked.status, 403)

  const anonNetwork = await call(base, '/api/network')
  assert.equal(anonNetwork.status, 401)
  assert.deepEqual(anonNetwork.body, { error: 'Нужен вход' })

  const rootCookie = await login(base, 'root', 'rootpass')
  const network = await call(base, '/api/network', { cookie: rootCookie })
  assert.equal(network.status, 200)
  assert.deepEqual(Object.keys(network.body), ['addresses'])
  assert.ok(Array.isArray(network.body.addresses))

  for (const [method, url] of [['GET', '/api/nothing'], ['POST', '/api/quizzes/a/b/c'], ['DELETE', '/api/rooms']]) {
    const missing = await call(base, url, { method })
    assert.equal(missing.status, 404, `${method} ${url}`)
    assert.deepEqual(missing.body, { error: 'Такого запроса нет' })
  }

  const handshake = await call(base, '/socket.io/?EIO=4&transport=polling')
  assert.equal(handshake.status, 200)
  assert.match(handshake.text, /^0\{"sid":/)
})

test('вход, профиль, выход, отзыв при смене пароля и cookie сессии', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const host = await createHost('host', 'secret1')
  const db = await rawDb()
  const hostRow = await db.get('SELECT password_hash FROM users WHERE id = ?', host.id)
  const hostVer = sessionFingerprint(hostRow.password_hash)

  assert.deepEqual((await call(base, '/api/me')).body, { ok: false })

  const wrong = await call(base, '/api/login', { method: 'POST', json: { login: 'host', password: 'nope-nope' } })
  assert.equal(wrong.status, 401)
  assert.deepEqual(wrong.body, { error: 'Неверный логин или пароль' })
  const empty = await call(base, '/api/login', { method: 'POST' })
  assert.equal(empty.status, 401)
  assert.deepEqual(empty.body, { error: 'Неверный логин или пароль' })

  const ok = await call(base, '/api/login', { method: 'POST', json: { login: ' HOST ', password: 'secret1' } })
  assert.equal(ok.status, 200)
  assert.deepEqual(ok.body, { ok: true, login: 'host', role: 'host', displayName: 'host' })
  const setCookie = ok.headers.get('set-cookie')
  assert.match(setCookie, /^session=[\w-]+\.[\w-]+; Max-Age=1209600; Path=\/; Expires=.+; HttpOnly; SameSite=Lax$/)
  const cookie = setCookie.split(';')[0]

  const me = await call(base, '/api/me', { cookie })
  assert.equal(me.status, 200)
  assert.deepEqual(me.body, {
    ok: true,
    id: host.id,
    login: 'host',
    role: 'host',
    displayName: 'host',
    regionId: null,
    regionName: null,
    organizationId: null,
    organizationName: null,
    classId: null,
    className: null,
    classLabel: null,
    band: null,
  })

  const [data, sig] = cookie.slice('session='.length).split('.')
  const flipped = `session=${data}.${sig.startsWith('A') ? 'B' : 'A'}${sig.slice(1)}`
  assert.deepEqual((await call(base, '/api/me', { cookie: flipped })).body, { ok: false })
  assert.deepEqual((await call(base, '/api/me', { cookie: 'session=garbage' })).body, { ok: false })
  assert.deepEqual((await call(base, '/api/me', { cookie: forgeSession({ userId: host.id, exp: Date.now() - 1000, ver: hostVer }) })).body, { ok: false })
  assert.deepEqual((await call(base, '/api/me', { cookie: forgeSession({ userId: host.id, exp: Date.now() + 60000 }) })).body, { ok: false })
  assert.deepEqual((await call(base, '/api/me', { cookie: forgeSession({ userId: host.id, exp: Date.now() + 60000, ver: 'stale-version' }) })).body, { ok: false })
  assert.deepEqual((await call(base, '/api/me', { cookie: forgeSession({ userId: 'nobody', exp: Date.now() + 60000, ver: hostVer }) })).body, { ok: false })
  assert.equal((await call(base, '/api/me', { cookie: forgeSession({ userId: host.id, exp: Date.now() + 60000, ver: hostVer }) })).body.login, 'host')

  const logout = await call(base, '/api/logout', { method: 'POST', cookie })
  assert.equal(logout.status, 200)
  assert.deepEqual(logout.body, { ok: true })
  assert.equal(logout.headers.get('set-cookie'), 'session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax')

  process.env.COOKIE_SECURE = '1'
  try {
    const secure = await call(base, '/api/login', { method: 'POST', json: { login: 'host', password: 'secret1' } })
    assert.match(secure.headers.get('set-cookie'), /^session=[\w-]+\.[\w-]+; Max-Age=1209600; Path=\/; Expires=.+; HttpOnly; Secure; SameSite=Lax$/)
    assert.equal(secure.headers.get('strict-transport-security'), 'max-age=31536000; includeSubDomains')
  } finally {
    delete process.env.COOKIE_SECURE
  }

  // Смена пароля немедленно отзывает старые cookie-сессии.
  const rootCookie = await login(base, 'root', 'rootpass')
  const region = (await call(base, '/api/admin/regions', { method: 'POST', cookie: rootCookie, json: { name: 'Северный регион' } })).body
  const admin = (await call(base, '/api/admin/regional-admins', {
    method: 'POST',
    cookie: rootCookie,
    json: { login: 'reg.rotate', password: 'oldpass1', displayName: 'Смена Пароля', regionId: region.id },
  })).body
  const oldCookie = await login(base, 'reg.rotate', 'oldpass1')
  assert.equal((await call(base, '/api/me', { cookie: oldCookie })).body.ok, true)
  assert.equal((await call(base, '/api/admin/dashboard', { cookie: oldCookie })).status, 200)

  const changed = await call(base, `/api/admin/regional-admins/${admin.id}`, {
    method: 'PATCH',
    cookie: rootCookie,
    json: { displayName: 'Смена Пароля', regionId: region.id, password: 'newpass2' },
  })
  assert.equal(changed.status, 200)
  assert.deepEqual((await call(base, '/api/me', { cookie: oldCookie })).body, { ok: false })
  assert.equal((await call(base, '/api/admin/dashboard', { cookie: oldCookie })).status, 401)
  const freshCookie = await login(base, 'reg.rotate', 'newpass2')
  assert.equal((await call(base, '/api/admin/dashboard', { cookie: freshCookie })).status, 200)
})

test('права: без входа 401, чужая роль 403', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  await createHost('host2', 'secret1')
  const hostCookie = await login(base, 'host2', 'secret1')
  const rootCookie = await login(base, 'root', 'rootpass')

  for (const url of ['/api/quizzes', '/api/stats', '/api/results', '/api/template', '/api/admin/dashboard', '/api/lessons', '/api/network']) {
    const anonymous = await call(base, url)
    assert.equal(anonymous.status, 401, url)
    assert.deepEqual(anonymous.body, { error: 'Нужен вход' })
  }
  const ghost = await call(base, '/api/quizzes', { cookie: forgeSession({ userId: 'nobody', exp: Date.now() + 60000, ver: 'x' }) })
  assert.equal(ghost.status, 401)
  assert.deepEqual(ghost.body, { error: 'Нужен вход' })

  for (const url of ['/api/stats', '/api/results']) {
    const denied = await call(base, url, { cookie: rootCookie })
    assert.equal(denied.status, 403, url)
    assert.deepEqual(denied.body, { error: 'Недостаточно прав' })
  }
  for (const url of ['/api/quizzes', '/api/template', '/api/network']) {
    const allowed = await call(base, url, { cookie: rootCookie })
    assert.equal(allowed.status, 200, url)
  }
  assert.equal((await call(base, '/api/network', { cookie: hostCookie })).status, 200)

  const hostAdmin = await call(base, '/api/admin/dashboard', { cookie: hostCookie })
  assert.equal(hostAdmin.status, 403)
  assert.deepEqual(hostAdmin.body, { error: 'Недостаточно прав' })
  const hostLessons = await call(base, '/api/lessons', { cookie: hostCookie })
  assert.equal(hostLessons.status, 403)
  assert.deepEqual(hostLessons.body, { error: 'Недостаточно прав' })
})

test('разбор тела запроса: лимиты и битый JSON', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const rootCookie = await login(base, 'root', 'rootpass')

  const tooBig = await call(base, '/api/login', { method: 'POST', json: { login: 'root', password: 'x'.repeat(300 * 1024) } })
  assert.equal(tooBig.status, 413)
  const broken = await call(base, '/api/login', { method: 'POST', body: '{"login":', headers: { 'Content-Type': 'application/json' } })
  assert.equal(broken.status, 400)

  const lessonBody = await call(base, '/api/admin/lessons', { method: 'POST', cookie: rootCookie, json: { title: 'x', groups: { grades_5_9: true }, pad: 'a'.repeat(1024 * 1024) } })
  assert.equal(lessonBody.status, 400)
  assert.deepEqual(lessonBody.body, { error: 'Название урока: от 2 до 200 символов' })

  const anonBroken = await call(base, '/api/admin/lessons', {
    method: 'POST',
    body: '{"title":',
    headers: { 'Content-Type': 'application/json' },
  })
  assert.equal(anonBroken.status, 401)
  const anonLarge = await call(base, '/api/admin/lessons', {
    method: 'POST',
    json: { title: 'Длинный урок', pad: 'a'.repeat(300 * 1024) },
  })
  assert.equal(anonLarge.status, 401)
})

test('TRUST_PROXY включает trust proxy', async () => {
  const { createApp } = await import('../src/index.js')
  process.env.TRUST_PROXY = '1'
  try {
    const { app, io } = createApp()
    assert.equal(app.get('trust proxy'), 1)
    io.close()
  } finally {
    delete process.env.TRUST_PROXY
  }
  const { app, io } = createApp()
  assert.equal(app.get('trust proxy'), false)
  io.close()
})

test('собранный клиент и запасной маршрут SPA', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const indexFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist', 'index.html')
  const page = await call(base, '/host/quizzes')
  if (fs.existsSync(indexFile)) {
    assert.equal(page.status, 200)
    assert.match(page.headers.get('content-type'), /text\/html/)
    assert.equal(page.text, fs.readFileSync(indexFile, 'utf8'))
  } else {
    assert.equal(page.status, 404)
  }
  const api = await call(base, '/api/host/quizzes')
  assert.equal(api.status, 404)
  assert.deepEqual(api.body, { error: 'Такого запроса нет' })
})

test('ограничение неудачных попыток входа: логин отдельно от адреса', async (t) => {
  process.env.TRUST_PROXY = '1'
  let server
  try {
    server = await startServer()
  } finally {
    delete process.env.TRUST_PROXY
  }
  t.after(() => server.close())
  const { base } = server
  await createHost('real.user', 'secret1')

  for (let i = 0; i < 10; i += 1) {
    const attempt = await call(base, '/api/login', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.10' },
      json: { login: 'target.user', password: 'wrong' },
    })
    assert.equal(attempt.status, 401)
  }
  const accountBlocked = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '198.51.100.99' },
    json: { login: 'target.user', password: 'wrong' },
  })
  assert.equal(accountBlocked.status, 429)
  const otherLogin = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '198.51.100.10' },
    json: { login: 'someone.else', password: 'wrong' },
  })
  assert.equal(otherLogin.status, 401)

  for (let i = 0; i < 120; i += 1) {
    const attempt = await call(base, '/api/login', {
      method: 'POST',
      headers: { 'X-Forwarded-For': '198.51.100.11' },
      json: { login: `spray.${i}`, password: 'wrong' },
    })
    assert.equal(attempt.status, 401, `попытка ${i}`)
  }
  const ipBlocked = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '198.51.100.11' },
    json: { login: 'spray.blocked', password: 'wrong' },
  })
  assert.equal(ipBlocked.status, 429)
  const correct = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '198.51.100.11' },
    json: { login: 'real.user', password: 'secret1' },
  })
  assert.equal(correct.status, 200)
  const afterReset = await call(base, '/api/login', {
    method: 'POST',
    headers: { 'X-Forwarded-For': '198.51.100.11' },
    json: { login: 'after.reset', password: 'wrong' },
  })
  assert.equal(afterReset.status, 401)
})

test('регистрация учащегося: класс, литер без учёта регистра и вход', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const root = await login(base, 'root', 'rootpass')

  const region = (await call(base, '/api/admin/regions', {
    method: 'POST',
    cookie: root,
    json: { name: 'Алматинская область', nameKk: 'Алматы облысы' },
  })).body
  await call(base, '/api/admin/regional-admins', {
    method: 'POST',
    cookie: root,
    json: { login: 'almaty.reg', password: 'secret1', displayName: 'Серик', regionId: region.id },
  })
  const regCookie = await login(base, 'almaty.reg', 'secret1')
  const district = (await call(base, '/api/admin/districts', {
    method: 'POST',
    cookie: regCookie,
    json: { name: 'Карасайский район', nameKk: 'Қарасай ауданы' },
  })).body
  const school = (await call(base, '/api/admin/organizations', {
    method: 'POST',
    cookie: regCookie,
    json: { name: 'Школа №10', nameKk: '№10 мектеп', districtId: district.id, groups: { grades_5_9: true } },
  })).body
  await call(base, '/api/admin/org-admins', {
    method: 'POST',
    cookie: regCookie,
    json: { login: 'almaty.org', password: 'secret1', displayName: 'Директор', organizationId: school.id },
  })
  const orgCookie = await login(base, 'almaty.org', 'secret1')

  const options = await call(base, '/api/register/options')
  assert.equal(options.status, 200)
  assert.deepEqual(options.body.roles, [{ id: 'learner', label: 'Учащийся' }])
  assert.deepEqual(options.body.kinds, [{ id: 'school', label: 'Учащийся (1–11 кл.)' }, { id: 'student', label: 'Студент' }])
  assert.deepEqual(options.body.grades, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  assert.ok(options.body.regions.some((item) => item.id === region.id))
  assert.ok(options.body.districts.some((item) => item.id === district.id))
  assert.ok(options.body.organizations.some((item) => item.id === school.id && item.groups.grades_5_9 === true))
  assert.ok(Array.isArray(options.body.tracks))
  assert.ok(Array.isArray(options.body.studentClasses))

  const missingGrade = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Иван', lastName: 'Иванов', liter: 'а', password: 'secret1' },
  })
  assert.equal(missingGrade.status, 400)
  assert.equal(missingGrade.body.error, 'Выберите класс от 1 до 11')

  const badLiter = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Иван', lastName: 'Иванов', grade: 11, liter: '11', password: 'secret1' },
  })
  assert.equal(badLiter.status, 400)
  assert.equal(badLiter.body.error, 'Литер: от 1 до 3 букв')

  const badRole = await call(base, '/api/register', {
    method: 'POST',
    json: { role: 'super', organizationId: school.id, firstName: 'Иван', lastName: 'Иванов', grade: 11, liter: 'а', password: 'secret1' },
  })
  assert.equal(badRole.status, 400)
  assert.equal(badRole.body.error, 'Сейчас доступна регистрация только для учащихся')

  const badPass = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Иван', lastName: 'Иванов', grade: 11, liter: 'а', password: '123' },
  })
  assert.equal(badPass.status, 400)

  const missingOrg = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: 'missing', firstName: 'Иван', lastName: 'Иванов', grade: 11, liter: 'а', password: 'secret1' },
  })
  assert.equal(missingOrg.status, 404)

  const first = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Арман', lastName: 'Сериков', grade: 11, liter: 'А', password: 'secret1' },
  })
  assert.equal(first.status, 201)
  assert.equal(first.body.ok, true)
  assert.equal(first.body.role, 'learner')
  assert.equal(first.body.login, 'serikov.arman')
  assert.equal(first.body.displayName, 'Сериков Арман')
  assert.equal(first.body.classLabel, '11а · 11 класс')
  assert.ok(first.headers.get('set-cookie'))
  const firstCookie = first.headers.get('set-cookie').split(';')[0]
  const me = await call(base, '/api/me', { cookie: firstCookie })
  assert.equal(me.body.role, 'learner')
  assert.equal(me.body.organizationId, school.id)
  assert.equal(me.body.classId, first.body.classId)
  assert.equal(me.body.classLabel, '11а · 11 класс')

  const sameClass = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Данияр', lastName: 'Сериков', grade: 11, liter: 'а', password: 'secret2' },
  })
  assert.equal(sameClass.status, 201)
  assert.equal(sameClass.body.login, 'serikov.daniyar')
  assert.equal(sameClass.body.classId, first.body.classId)

  const otherLiter = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Алия', lastName: 'Нурова', grade: 11, liter: ' Б ', password: 'secret2' },
  })
  assert.equal(otherLiter.status, 201)
  assert.notEqual(otherLiter.body.classId, first.body.classId)
  assert.equal(otherLiter.body.classLabel, '11б · 11 класс')

  const spaced = (await call(base, '/api/admin/classes', {
    method: 'POST',
    cookie: orgCookie,
    json: { grade: 11, name: '11 В' },
  })).body
  const joined = await call(base, '/api/register', {
    method: 'POST',
    json: { organizationId: school.id, firstName: 'Ерлан', lastName: 'Касымов', grade: 11, liter: 'в', password: 'secret2' },
  })
  assert.equal(joined.status, 201)
  assert.equal(joined.body.classId, spaced.id)

  const orgs = await call(base, '/api/admin/organizations', { cookie: regCookie })
  const updated = orgs.body.organizations.find((item) => item.id === school.id)
  assert.equal(updated.groups.grades_10_11, true)
  assert.equal(updated.groups.grades_5_9, true)

  const loginByLogin = await call(base, '/api/login', {
    method: 'POST',
    json: { login: 'serikov.arman', password: 'secret1' },
  })
  assert.equal(loginByLogin.status, 200)
  assert.equal(loginByLogin.body.role, 'learner')

  // Регистрация студента: автосоздание курса/группы, выбор существующих и изоляция от школ.
  const univ = (await call(base, '/api/admin/organizations', {
    method: 'POST',
    cookie: regCookie,
    json: { name: 'Университет', districtId: district.id, groups: { students: true } },
  })).body

  const studentIntoSchool = await call(base, '/api/register', {
    method: 'POST',
    json: {
      kind: 'student',
      organizationId: school.id,
      firstName: 'Мадина',
      lastName: 'Алиева',
      trackName: '1 курс',
      groupName: 'ИС-21',
      password: 'secret1',
    },
  })
  assert.equal(studentIntoSchool.status, 400)
  assert.equal(studentIntoSchool.body.error, 'Эта организация не принимает регистрацию студентов')
  const schoolAfter = (await call(base, '/api/admin/organizations', { cookie: regCookie })).body.organizations.find((item) => item.id === school.id)
  assert.equal(schoolAfter.groups.students, false)

  const pupilIntoUniv = await call(base, '/api/register', {
    method: 'POST',
    json: {
      kind: 'school',
      organizationId: univ.id,
      firstName: 'Арман',
      lastName: 'Алиев',
      grade: 10,
      liter: 'а',
      password: 'secret1',
    },
  })
  assert.equal(pupilIntoUniv.status, 400)
  assert.equal(pupilIntoUniv.body.error, 'Эта организация предназначена только для студентов')

  const studentCustom = await call(base, '/api/register', {
    method: 'POST',
    json: {
      kind: 'student',
      organizationId: univ.id,
      firstName: 'Мадина',
      lastName: 'Алиева',
      trackName: '1 курс',
      groupName: 'ИС-21',
      password: 'secret1',
    },
  })
  assert.equal(studentCustom.status, 201)
  assert.equal(studentCustom.body.classLabel, 'ИС-21 · 1 курс')

  const optsAfter = (await call(base, '/api/register/options')).body
  const createdTrack = optsAfter.tracks.find((item) => item.organizationId === univ.id && item.name === '1 курс')
  const createdGroup = optsAfter.studentClasses.find((item) => item.organizationId === univ.id && item.name === 'ИС-21')
  assert.ok(createdTrack)
  assert.ok(createdGroup)
  assert.equal(optsAfter.organizations.find((item) => item.id === univ.id).groups.students, true)

  const studentExisting = await call(base, '/api/register', {
    method: 'POST',
    json: {
      kind: 'student',
      organizationId: univ.id,
      firstName: 'Тимур',
      lastName: 'Алиев',
      trackId: createdTrack.id,
      classId: createdGroup.id,
      password: 'secret1',
    },
  })
  assert.equal(studentExisting.status, 201)
  assert.equal(studentExisting.body.classId, createdGroup.id)
  assert.equal(studentExisting.body.classLabel, 'ИС-21 · 1 курс')

  const studentByClassOnly = await call(base, '/api/register', {
    method: 'POST',
    json: {
      kind: 'student',
      organizationId: univ.id,
      firstName: 'Асель',
      lastName: 'Алиева',
      classId: createdGroup.id,
      password: 'secret1',
    },
  })
  assert.equal(studentByClassOnly.status, 201)
  assert.equal(studentByClassOnly.body.classId, createdGroup.id)

  // Старые pending-аккаунты из прошлой БД не могут войти и не проходят проверку сессии.
  const db = await rawDb()
  const { hashPassword } = await import('../src/infrastructure/passwords.js')
  const pendingId = crypto.randomUUID()
  const pendingHash = await hashPassword('secret1')
  await db.run(
    "INSERT INTO users (id, login, password_hash, created_at, role, display_name, organization_id, status) VALUES (?, ?, ?, ?, 'org', ?, ?, 'pending')",
    pendingId,
    'legacy.pending',
    pendingHash,
    new Date().toISOString(),
    'Старая заявка',
    school.id,
  )
  const pendingLogin = await call(base, '/api/login', { method: 'POST', json: { login: 'legacy.pending', password: 'secret1' } })
  assert.equal(pendingLogin.status, 401)
  const pendingMe = await call(base, '/api/me', {
    cookie: forgeSession({ userId: pendingId, exp: Date.now() + 60000, ver: sessionFingerprint(pendingHash) }),
  })
  assert.deepEqual(pendingMe.body, { ok: false })
})
