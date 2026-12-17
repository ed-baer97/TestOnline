import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { createHost, useTestDatabase } from './helpers/db.js'
import { call, login, startServer } from './helpers/http.js'

await useTestDatabase('api-quizzes')
process.env.SESSION_SECRET = 'test-secret'
process.env.SUPER_LOGIN = 'root'
process.env.SUPER_PASSWORD = 'rootpass'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const geography = {
  title: '  География  ',
  questions: [{
    id: 'q-1',
    text: 'Столица   Франции?',
    timeLimit: 30,
    correctIndex: 2,
    options: [{ text: 'Рим' }, { text: '' }, { text: 'Париж' }],
  }],
}

test('квизы ведущего: создание, правка, удаление и чужие квизы', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const host = await createHost('host', 'secret1')
  const cookie = await login(base, 'host', 'secret1')

  const initial = await call(base, '/api/quizzes', { cookie })
  assert.equal(initial.status, 200)
  assert.equal(initial.body.quizzes.length, 1)
  const demo = initial.body.quizzes[0]
  assert.deepEqual(Object.keys(demo), ['id', 'title', 'lang', 'regionId', 'regionName', 'regionNameKk', 'questionCount', 'updatedAt', 'editable'])
  assert.equal(demo.lang, 'ru')
  assert.equal(demo.title, 'Демо: общий кругозор')
  assert.equal(demo.questionCount, 5)

  const invalid = [
    [{}, 'Название короче 2 символов'],
    [{ title: 'x', questions: [] }, 'Название короче 2 символов'],
    [{ title: 'Квиз', questions: [] }, 'Нужен хотя бы один вопрос, максимум 50'],
    [{ title: 'Квиз', questions: [{ text: 'a', timeLimit: 10, correctIndex: 0, options: [{ text: '1' }, { text: '2' }] }] }, 'Вопрос 1: текст от 2 до 200 символов'],
    [{ title: 'Квиз', questions: [{ text: 'Вопрос', timeLimit: 15, correctIndex: 0, options: [{ text: '1' }, { text: '2' }] }] }, 'Вопрос 1: время 10, 20, 30 или 60 секунд'],
    [{ title: 'Квиз', questions: [{ text: 'Вопрос', timeLimit: 10, correctIndex: 0, options: [{ text: '1' }] }] }, 'Вопрос 1: от 2 до 4 вариантов'],
  ]
  for (const [body, message] of invalid) {
    const response = await call(base, '/api/quizzes', { method: 'POST', cookie, json: body })
    assert.equal(response.status, 400, message)
    assert.deepEqual(response.body, { error: message })
  }
  const noBody = await call(base, '/api/quizzes', { method: 'POST', cookie })
  assert.equal(noBody.status, 400)
  assert.deepEqual(noBody.body, { error: 'Название короче 2 символов' })

  const created = await call(base, '/api/quizzes', { method: 'POST', cookie, json: geography })
  assert.equal(created.status, 201)
  const quiz = created.body
  assert.deepEqual(Object.keys(quiz), ['id', 'userId', 'ownerRole', 'regionId', 'regionName', 'regionNameKk', 'title', 'lang', 'questions', 'createdAt', 'updatedAt', 'editable'])
  assert.equal(quiz.userId, host.id)
  assert.equal(quiz.title, 'География')
  assert.deepEqual(quiz.questions, [{
    id: 'q-1',
    text: 'Столица Франции?',
    timeLimit: 30,
    options: [{ text: 'Рим' }, { text: 'Париж' }],
    correctIndex: 1,
  }])
  assert.deepEqual(Object.keys(quiz.questions[0]), ['id', 'text', 'timeLimit', 'options', 'correctIndex'])
  assert.equal(quiz.createdAt, quiz.updatedAt)

  const fetched = await call(base, `/api/quizzes/${quiz.id}`, { cookie })
  assert.equal(fetched.status, 200)
  assert.deepEqual(fetched.body, quiz)
  const missing = await call(base, '/api/quizzes/missing', { cookie })
  assert.equal(missing.status, 404)
  assert.deepEqual(missing.body, { error: 'Квиз не найден' })

  const generated = await call(base, '/api/quizzes', {
    method: 'POST',
    cookie,
    json: { title: `Без id ${'А'.repeat(90)}`, questions: [{ text: 'Вопрос?', timeLimit: 60, correctIndex: 0, options: [{ text: 'А'.repeat(120) }, { text: 'Нет' }] }] },
  })
  assert.match(generated.body.questions[0].id, /^[0-9a-f-]{36}$/)
  assert.equal(generated.body.title.length, 97)
  assert.equal(generated.body.questions[0].options[0].text.length, 120)

  await new Promise((resolve) => setTimeout(resolve, 5))
  const updated = await call(base, `/api/quizzes/${quiz.id}`, {
    method: 'PUT',
    cookie,
    json: { title: 'География 2', questions: quiz.questions },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.title, 'География 2')
  assert.equal(updated.body.createdAt, quiz.createdAt)
  assert.ok(updated.body.updatedAt > quiz.updatedAt)
  const badUpdate = await call(base, `/api/quizzes/${quiz.id}`, { method: 'PUT', cookie, json: { title: 'x' } })
  assert.equal(badUpdate.status, 400)
  assert.deepEqual(badUpdate.body, { error: 'Название короче 2 символов' })
  const missingUpdate = await call(base, '/api/quizzes/missing', { method: 'PUT', cookie, json: geography })
  assert.equal(missingUpdate.status, 404)
  assert.deepEqual(missingUpdate.body, { error: 'Квиз не найден' })

  const listed = await call(base, '/api/quizzes', { cookie })
  assert.equal(listed.body.quizzes[0].title, 'География 2')
  assert.equal(listed.body.quizzes[1].title.length, 97)
  assert.equal(listed.body.quizzes[2].title, 'Демо: общий кругозор')

  await createHost('other', 'secret2')
  const otherCookie = await login(base, 'other', 'secret2')
  assert.equal((await call(base, `/api/quizzes/${quiz.id}`, { cookie: otherCookie })).status, 404)
  assert.equal((await call(base, `/api/quizzes/${quiz.id}`, { method: 'PUT', cookie: otherCookie, json: geography })).status, 404)
  const otherDelete = await call(base, `/api/quizzes/${quiz.id}`, { method: 'DELETE', cookie: otherCookie })
  assert.equal(otherDelete.status, 404)
  assert.deepEqual(otherDelete.body, { error: 'Квиз не найден' })
  assert.deepEqual((await call(base, '/api/quizzes', { cookie: otherCookie })).body.quizzes.map((item) => item.title), ['Демо: общий кругозор'])

  const removed = await call(base, `/api/quizzes/${quiz.id}`, { method: 'DELETE', cookie })
  assert.equal(removed.status, 200)
  assert.deepEqual(removed.body, { ok: true })
  assert.equal((await call(base, `/api/quizzes/${quiz.id}`, { method: 'DELETE', cookie })).status, 404)
})

test('шаблон и импорт Excel по API', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  await createHost('excel', 'secret1')
  const cookie = await login(base, 'excel', 'secret1')

  const template = await call(base, '/api/template', { cookie })
  assert.equal(template.status, 200)
  assert.equal(template.headers.get('content-type'), XLSX)
  assert.equal(template.headers.get('content-disposition'), 'attachment; filename="testonline-shablon.xlsx"')
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(template.buffer)
  assert.equal(book.worksheets[0].name, 'Вопросы')
  assert.deepEqual(book.worksheets[0].getRow(1).values.slice(1), ['Вопрос', 'Вариант 1', 'Вариант 2', 'Вариант 3', 'Вариант 4'])
  assert.equal(book.worksheets[0].rowCount, 3)

  const broken = t.mock.method(ExcelJS.Workbook.prototype, 'addWorksheet', () => {
    throw new Error('шаблон не собрался')
  })
  const failed = await call(base, '/api/template', { cookie })
  broken.mock.restore()
  assert.equal(failed.status, 500)
  assert.deepEqual(failed.body, { error: 'Ошибка сервера' })

  const octet = { 'Content-Type': 'application/octet-stream' }
  const empty = await call(base, '/api/import', { method: 'POST', cookie, headers: octet, body: Buffer.alloc(0) })
  assert.equal(empty.status, 400)
  assert.deepEqual(empty.body, { error: 'Файл пустой' })
  const notOctet = await call(base, '/api/import', { method: 'POST', cookie, headers: { 'Content-Type': 'text/plain' }, body: 'abc' })
  assert.equal(notOctet.status, 400)
  assert.deepEqual(notOctet.body, { error: 'Файл пустой' })
  const garbage = await call(base, '/api/import', { method: 'POST', cookie, headers: octet, body: Buffer.from('not an xlsx') })
  assert.equal(garbage.status, 400)
  assert.deepEqual(garbage.body, { error: 'Не удалось прочитать файл. Нужен Excel .xlsx' })

  const unmarked = new ExcelJS.Workbook()
  unmarked.addWorksheet('Вопросы').addRow(['Два плюс два?', '4', '5'])
  const rejected = await call(base, '/api/import', { method: 'POST', cookie, headers: octet, body: Buffer.from(await unmarked.xlsx.writeBuffer()) })
  assert.equal(rejected.status, 400)
  assert.deepEqual(rejected.body, { error: 'Строка 1: залейте правильный ответ цветом, отличным от белого' })

  const fromTemplate = await call(base, '/api/import', { method: 'POST', cookie, headers: octet, body: template.buffer })
  assert.equal(fromTemplate.status, 200)
  assert.deepEqual(fromTemplate.body.questions.map(({ id, ...question }) => question), [
    { text: 'Столица Франции?', timeLimit: 20, options: [{ text: 'Париж' }, { text: 'Рим' }, { text: 'Берлин' }, { text: 'Мадрид' }], correctIndex: 0 },
    { text: 'Сколько будет 7 × 8?', timeLimit: 20, options: [{ text: '56' }, { text: '54' }, { text: '64' }, { text: '48' }], correctIndex: 0 },
  ])

  const tooBig = await call(base, '/api/import', { method: 'POST', cookie, headers: octet, body: Buffer.alloc(2 * 1024 * 1024 + 10) })
  assert.equal(tooBig.status, 413)
})

test('сводка и итоги ведущего без игр', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  await createHost('stats', 'secret1')
  const cookie = await login(base, 'stats', 'secret1')
  const [demo] = (await call(base, '/api/quizzes', { cookie })).body.quizzes

  const overview = await call(base, '/api/stats', { cookie })
  assert.equal(overview.status, 200)
  assert.deepEqual(overview.body, {
    quizzes: 1,
    runs: 0,
    participants: 0,
    averageScore: null,
    byQuiz: [{ quizId: demo.id, title: 'Демо: общий кругозор', questionCount: 5, runs: 0, participants: 0, averageScore: null }],
    recent: [],
    history: [],
  })

  const results = await call(base, '/api/results', { cookie })
  assert.deepEqual(results.body, { results: [] })

  const stats = await call(base, `/api/quizzes/${demo.id}/stats`, { cookie })
  assert.equal(stats.status, 200)
  assert.deepEqual(stats.body, {
    id: demo.id,
    title: 'Демо: общий кругозор',
    questionCount: 5,
    runs: 0,
    participants: 0,
    averageScore: null,
    questions: [
      'Столица Франции?',
      'Сколько планет в Солнечной системе?',
      'Какой газ составляет большую часть воздуха?',
      'Сколько будет 7 × 8?',
      'Самый большой океан Земли?',
    ].map((text) => ({ text, correct: 0, total: 0, rate: null })),
    sessions: [],
  })
  const missing = await call(base, '/api/quizzes/missing/stats', { cookie })
  assert.equal(missing.status, 404)
  assert.deepEqual(missing.body, { error: 'Квиз не найден' })
})

test('администратор платформы создаёт и редактирует свой квиз, но не запускает комнаты', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const cookie = await login(base, 'root', 'rootpass')

  const created = await call(base, '/api/quizzes', { method: 'POST', cookie, json: geography })
  assert.equal(created.status, 201)
  assert.equal(created.body.title, 'География')

  const listed = await call(base, '/api/quizzes', { cookie })
  assert.deepEqual(listed.body.quizzes.map((item) => item.title), ['География'])

  const room = await call(base, '/api/rooms', { method: 'POST', cookie, json: { quizId: created.body.id } })
  assert.equal(room.status, 403)
  assert.deepEqual(room.body, { error: 'Недостаточно прав' })

  const stats = await call(base, '/api/stats', { cookie })
  assert.equal(stats.status, 403)
  assert.deepEqual(stats.body, { error: 'Недостаточно прав' })

  assert.equal((await call(base, `/api/quizzes/${created.body.id}`, { method: 'DELETE', cookie })).status, 200)
})

test('региональные и платформенные квизы: права super, regional и видимость при запуске', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server
  const root = await login(base, 'root', 'rootpass')

  const regA = (await call(base, '/api/admin/regions', { method: 'POST', cookie: root, json: { name: 'Регион А' } })).body
  const regB = (await call(base, '/api/admin/regions', { method: 'POST', cookie: root, json: { name: 'Регион Б' } })).body
  await call(base, '/api/admin/regional-admins', { method: 'POST', cookie: root, json: { login: 'reg.qa', password: 'secret1', displayName: 'Рег А', regionId: regA.id } })
  await call(base, '/api/admin/regional-admins', { method: 'POST', cookie: root, json: { login: 'reg.qb', password: 'secret1', displayName: 'Рег Б', regionId: regB.id } })
  const regACookie = await login(base, 'reg.qa', 'secret1')
  const regBCookie = await login(base, 'reg.qb', 'secret1')

  const orgA = (await call(base, '/api/admin/organizations', { method: 'POST', cookie: regACookie, json: { name: 'Школа А', groups: { grades_5_9: true } } })).body
  const orgB = (await call(base, '/api/admin/organizations', { method: 'POST', cookie: regBCookie, json: { name: 'Школа Б', groups: { grades_5_9: true } } })).body
  await call(base, '/api/admin/org-admins', { method: 'POST', cookie: regACookie, json: { login: 'org.qa', password: 'secret1', displayName: 'Орг А', organizationId: orgA.id } })
  await call(base, '/api/admin/org-admins', { method: 'POST', cookie: regBCookie, json: { login: 'org.qb', password: 'secret1', displayName: 'Орг Б', organizationId: orgB.id } })
  const orgACookie = await login(base, 'org.qa', 'secret1')
  const orgBCookie = await login(base, 'org.qb', 'secret1')

  const superQuiz = (await call(base, '/api/quizzes', { method: 'POST', cookie: root, json: { ...geography, title: 'Общий квиз' } })).body
  const regQuizA = (await call(base, '/api/quizzes', { method: 'POST', cookie: regACookie, json: { ...geography, title: 'Квиз А' } })).body
  const regQuizB = (await call(base, '/api/quizzes', { method: 'POST', cookie: regBCookie, json: { ...geography, title: 'Квиз Б' } })).body
  assert.equal(regQuizA.regionId, regA.id)

  const regAList = (await call(base, '/api/quizzes', { cookie: regACookie })).body.quizzes
  assert.deepEqual(regAList.map((item) => [item.title, item.editable]), [['Квиз А', true], ['Общий квиз', false]])

  // Regional не может править/удалять общий квиз и не видит квиз чужого региона.
  assert.equal((await call(base, `/api/quizzes/${superQuiz.id}`, { method: 'PUT', cookie: regACookie, json: geography })).status, 403)
  assert.equal((await call(base, `/api/quizzes/${superQuiz.id}`, { method: 'DELETE', cookie: regACookie })).status, 403)
  assert.equal((await call(base, `/api/quizzes/${regQuizB.id}`, { cookie: regACookie })).status, 404)

  // Super видит и редактирует региональные квизы.
  const superList = (await call(base, '/api/quizzes', { cookie: root })).body.quizzes
  assert.equal(superList.some((item) => item.id === regQuizA.id), true)
  const superEdited = await call(base, `/api/quizzes/${regQuizA.id}`, { method: 'PUT', cookie: root, json: { ...geography, title: 'Квиз А+' } })
  assert.equal(superEdited.status, 200)
  assert.equal(superEdited.body.title, 'Квиз А+')

  // Админы организаций видят общие + квизы своего региона.
  const launchA = (await call(base, '/api/admin/launch-quizzes', { cookie: orgACookie })).body.quizzes.map((item) => item.id)
  const launchB = (await call(base, '/api/admin/launch-quizzes', { cookie: orgBCookie })).body.quizzes.map((item) => item.id)
  assert.equal(launchA.includes(superQuiz.id), true)
  assert.equal(launchA.includes(regQuizA.id), true)
  assert.equal(launchA.includes(regQuizB.id), false)
  assert.equal(launchB.includes(regQuizA.id), false)

  // Удаление регионального админа не скрывает его региональные квизы.
  const regAdmins = (await call(base, '/api/admin/regional-admins', { cookie: root })).body.admins
  const regQaId = regAdmins.find((a) => a.login === 'reg.qa').id
  assert.equal((await call(base, `/api/admin/regional-admins/${regQaId}`, { method: 'DELETE', cookie: root })).status, 200)
  assert.equal((await call(base, '/api/quizzes', { cookie: root })).body.quizzes.some((item) => item.id === regQuizA.id), true)
  assert.equal((await call(base, '/api/admin/launch-quizzes', { cookie: orgACookie })).body.quizzes.some((item) => item.id === regQuizA.id), true)

  assert.equal((await call(base, `/api/quizzes/${regQuizA.id}`, { method: 'DELETE', cookie: root })).status, 200)
})
