import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { createHost, useTestDatabase } from './helpers/db.js'
import { call, login, startServer } from './helpers/http.js'

await useTestDatabase('api-employees')
process.env.SESSION_SECRET = 'test-secret'
process.env.SUPER_LOGIN = 'root'
process.env.SUPER_PASSWORD = 'rootpass'

const pixelBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
const pixel = `data:image/png;base64,${pixelBase64}`

async function buildEmployeesXlsx() {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Сотрудники')
  ws.addRow(['Отдел', 'ФИО', 'Логин', 'Пароль'])
  ws.addRow(['Юридический', 'Смирнов Алексей', '', ''])
  ws.addRow(['', 'Алиева Дана', 'dana.emp', 'secret1'])
  return Buffer.from(await wb.xlsx.writeBuffer())
}

test('контур сотрудников: отделы, сотрудники, уроки, приватные квизы, изоляция и статистика', async (t) => {
  const server = await startServer()
  t.after(() => server.close())
  const { base } = server

  const root = await login(base, 'root', 'rootpass')
  await createHost('host1', 'secret1')
  const host = await login(base, 'host1', 'secret1')

  const regionA = (await call(base, '/api/admin/regions', { method: 'POST', cookie: root, json: { name: 'Регион А' } })).body
  const regionB = (await call(base, '/api/admin/regions', { method: 'POST', cookie: root, json: { name: 'Регион Б' } })).body
  await call(base, '/api/admin/regional-admins', { method: 'POST', cookie: root, json: { login: 'regA', password: 'secret1', displayName: 'Админ А', regionId: regionA.id } })
  await call(base, '/api/admin/regional-admins', { method: 'POST', cookie: root, json: { login: 'regB', password: 'secret1', displayName: 'Админ Б', regionId: regionB.id } })
  const regA = await login(base, 'regA', 'secret1')
  const regB = await login(base, 'regB', 'secret1')

  // Школа и ученик в Регионе А для проверки изоляции.
  const org = (await call(base, '/api/admin/organizations', { method: 'POST', cookie: regA, json: { name: 'Школа №1', groups: { grades_5_9: true } } })).body
  await call(base, '/api/admin/org-admins', { method: 'POST', cookie: regA, json: { login: 'org1', password: 'secret1', displayName: 'Директор', organizationId: org.id } })
  const orgCookie = await login(base, 'org1', 'secret1')
  const klass = (await call(base, '/api/admin/classes', { method: 'POST', cookie: orgCookie, json: { grade: 5, name: '5а' } })).body
  await call(base, '/api/admin/learners', { method: 'POST', cookie: orgCookie, json: { login: 'pupil1', password: 'secret1', displayName: 'Ученик 1', classId: klass.id } })
  const pupil = await login(base, 'pupil1', 'secret1')

  // org, learner и host не имеют доступа к API сотрудников.
  for (const cookie of [orgCookie, pupil, host]) {
    assert.equal((await call(base, '/api/admin/employees', { cookie })).status, 403)
    assert.equal((await call(base, '/api/admin/employee-groups', { cookie })).status, 403)
    assert.equal((await call(base, '/api/admin/employee-stats', { cookie })).status, 403)
  }

  // Отделы.
  const groupLegal = (await call(base, '/api/admin/employee-groups', { method: 'POST', cookie: regA, json: { name: 'Юридический', nameKk: 'Заң бөлімі' } })).body
  const groupIt = (await call(base, '/api/admin/employee-groups', { method: 'POST', cookie: regA, json: { name: 'ИТ-отдел' } })).body
  assert.ok(groupLegal.id && groupIt.id)

  // Сотрудник вручную + списком ФИО + Excel.
  const emp1Res = await call(base, '/api/admin/employees', {
    method: 'POST',
    cookie: regA,
    json: { login: 'emp1', password: 'secret1', displayName: 'Иванов Пётр', employeeGroupId: groupLegal.id },
  })
  assert.equal(emp1Res.status, 201)
  const emp2Res = await call(base, '/api/admin/employees', {
    method: 'POST',
    cookie: regA,
    json: { login: 'emp2', password: 'secret1', displayName: 'Петрова Анна', employeeGroupId: groupIt.id },
  })
  assert.equal(emp2Res.status, 201)

  const bulkRes = await call(base, '/api/admin/employees/bulk', {
    method: 'POST',
    cookie: regA,
    json: { employeeGroupId: groupLegal.id, text: 'Қасымова Аида\nСейітов Нұрлан' },
  })
  assert.equal(bulkRes.status, 200)
  assert.equal(bulkRes.body.created, 2)

  const xlsxBuf = await buildEmployeesXlsx()
  const importRes = await fetch(`${base}/api/admin/employees/import`, {
    method: 'POST',
    headers: { Cookie: regA, 'Content-Type': 'application/octet-stream' },
    body: xlsxBuf,
  })
  const importBody = await importRes.json()
  assert.equal(importRes.status, 200)
  assert.equal(importBody.created, 2)

  // Проверка профиля сотрудника.
  const emp1 = await login(base, 'emp1', 'secret1')
  const emp2 = await login(base, 'emp2', 'secret1')
  const empMe = (await call(base, '/api/me', { cookie: emp1 })).body
  assert.equal(empMe.role, 'employee')
  assert.equal(empMe.regionId, regionA.id)
  assert.equal(empMe.employeeGroupId, groupLegal.id)
  assert.equal(empMe.employeeGroupName, 'Юридический')

  // Нельзя удалить непустой отдел.
  const delBusyGroup = await call(base, `/api/admin/employee-groups/${groupLegal.id}`, { method: 'DELETE', cookie: regA })
  assert.equal(delBusyGroup.status, 400)

  // Раздел и урок для сотрудников с картинкой слайда.
  const section = (await call(base, '/api/admin/lesson-sections', {
    method: 'POST',
    cookie: regA,
    json: { name: 'Комплаенс', audience: 'employees' },
  })).body
  assert.equal(section.audience, 'employees')

  const lessonRes = await call(base, '/api/admin/lessons', {
    method: 'POST',
    cookie: regA,
    json: {
      title: 'Безопасность сотрудников',
      audience: 'employees',
      sectionId: section.id,
      format: 'slides',
      slides: [{ kind: 'image', dataUrl: pixel, caption: 'Памятка' }],
      questions: [{ text: 'Можно ли передавать пароль?', correctIndex: 1, options: [{ text: 'Да' }, { text: 'Нет' }] }],
    },
  })
  assert.equal(lessonRes.status, 201)
  const lesson = lessonRes.body
  assert.equal(lesson.audience, 'employees')
  const slideImageUrl = lesson.slides[0].imageUrl

  // Сотрудник видит урок и картинку слайда; школьники, org и другой регион — нет.
  const empLessons = (await call(base, '/api/lessons', { cookie: emp1 })).body.lessons
  assert.deepEqual(empLessons.map((item) => item.id), [lesson.id])
  assert.equal((await fetch(`${base}${slideImageUrl}`, { headers: { Cookie: emp1 } })).status, 200)
  assert.equal((await fetch(`${base}${slideImageUrl}`, { headers: { Cookie: pupil } })).status, 404)
  assert.equal((await call(base, `/api/lessons/${lesson.id}`, { cookie: orgCookie })).status, 404)
  assert.equal((await call(base, `/api/lessons/${lesson.id}`, { cookie: regB })).status, 404)
  assert.equal((await call(base, '/api/lessons?audience=employees', { cookie: regB })).body.lessons.length, 0)
  assert.equal((await call(base, '/api/lessons?audience=employees', { cookie: orgCookie })).body.lessons.length, 0)

  // Прохождение теста сотрудником и блокировка повторной попытки.
  const firstCheck = await call(base, `/api/lessons/${lesson.id}/check`, {
    method: 'POST',
    cookie: emp1,
    json: { answers: [{ questionId: lesson.questions[0].id, optionIndex: 1 }] },
  })
  assert.equal(firstCheck.status, 200)
  assert.equal(firstCheck.body.score, 1)
  assert.equal(firstCheck.body.repeated, false)
  const secondCheck = await call(base, `/api/lessons/${lesson.id}/check`, {
    method: 'POST',
    cookie: emp1,
    json: { answers: [{ questionId: lesson.questions[0].id, optionIndex: 0 }] },
  })
  assert.equal(secondCheck.body.repeated, true)
  assert.equal(secondCheck.body.score, 1)

  // Приватный квиз для сотрудников.
  const quiz = (await call(base, '/api/quizzes', {
    method: 'POST',
    cookie: regA,
    json: {
      title: 'Внутренний квиз',
      audience: 'employees',
      questions: [{ text: '2+2?', timeLimit: 60, correctIndex: 0, options: [{ text: '4' }, { text: '5' }] }],
    },
  })).body
  assert.equal(quiz.audience, 'employees')

  // org-админ не видит квиз сотрудников в launch-quizzes и не может его запустить.
  const orgLaunchQuizzes = (await call(base, '/api/admin/launch-quizzes', { cookie: orgCookie })).body.quizzes
  assert.ok(!orgLaunchQuizzes.some((q) => q.id === quiz.id))
  assert.equal((await call(base, '/api/rooms', { method: 'POST', cookie: orgCookie, json: { quizId: quiz.id, mode: 'private', organizationId: org.id, classId: klass.id } })).status, 404)

  // Запуск квиза только для Юридического отдела.
  const roomRes = await call(base, '/api/rooms', {
    method: 'POST',
    cookie: regA,
    json: { quizId: quiz.id, mode: 'private', scope: 'employees', employeeGroupId: groupLegal.id },
  })
  assert.equal(roomRes.status, 201)
  assert.equal(roomRes.body.scope, 'employees')
  const { code, hostToken } = roomRes.body

  // emp1 (Юридический) видит комнату, emp2 (ИТ) и ученик — нет.
  assert.deepEqual((await call(base, '/api/learn/live', { cookie: emp1 })).body.quizzes.map((q) => q.code), [code])
  assert.deepEqual((await call(base, '/api/learn/live', { cookie: emp2 })).body.quizzes, [])
  assert.deepEqual((await call(base, '/api/learn/live', { cookie: pupil })).body.quizzes, [])

  // Подключение к комнате.
  assert.equal((await call(base, `/api/rooms/${code}/join`, { method: 'POST', cookie: emp2, json: { playerToken: 'emp-token-000000000002' } })).status, 400)
  assert.equal((await call(base, `/api/rooms/${code}/join`, { method: 'POST', cookie: pupil, json: { playerToken: 'pup-token-000000000001' } })).status, 400)
  const joinOk = await call(base, `/api/rooms/${code}/join`, { method: 'POST', cookie: emp1, json: { playerToken: 'emp-token-000000000001' } })
  assert.equal(joinOk.status, 200)

  // Завершаем квиз: lobby -> question -> reveal -> podium.
  await call(base, `/api/rooms/${code}/advance`, { method: 'POST', json: { hostToken } })
  await call(base, `/api/rooms/${code}/answer`, { method: 'POST', json: { playerToken: 'emp-token-000000000001', optionIndex: 0 } })
  await call(base, `/api/rooms/${code}/advance`, { method: 'POST', json: { hostToken } })
  await call(base, `/api/rooms/${code}/advance`, { method: 'POST', json: { hostToken } })
  await new Promise((resolve) => setTimeout(resolve, 100))

  // Статистика сотрудников включает урок и квиз, а школьная platformStats — нет.
  const empStats = (await call(base, '/api/admin/employee-stats', { cookie: regA })).body
  assert.equal(empStats.totals.employees, 6)
  assert.equal(empStats.totals.activeEmployees, 1)
  assert.equal(empStats.totals.attempts, 1)
  assert.equal(empStats.totals.quizRuns, 1)
  assert.equal(empStats.totals.quizParticipants, 1)

  const quizStats = (await call(base, `/api/quizzes/${quiz.id}/stats`, { cookie: regA })).body
  assert.equal(quizStats.runs, 1)
  assert.equal(quizStats.participants, 1)

  const pStats = (await call(base, '/api/admin/platform-stats', { cookie: regA })).body
  assert.equal(pStats.totals.learners, 1)
  assert.equal(pStats.totals.attempts, 0)
  assert.equal(pStats.totals.quizRuns, 0)
  assert.ok(!pStats.lessons.some((l) => l.id === lesson.id))

  // Нельзя удалить регион, пока в нём есть сотрудники и отделы.
  const regionC = (await call(base, '/api/admin/regions', { method: 'POST', cookie: root, json: { name: 'Регион В' } })).body
  await call(base, '/api/admin/regional-admins', { method: 'POST', cookie: root, json: { login: 'regC', password: 'secret1', displayName: 'Админ В', regionId: regionC.id } })
  const regC = await login(base, 'regC', 'secret1')
  const regCAdmin = (await call(base, '/api/me', { cookie: regC })).body
  await call(base, '/api/admin/employee-groups', { method: 'POST', cookie: regC, json: { name: 'Отдел В' } })
  await call(base, `/api/admin/regional-admins/${regCAdmin.id}`, { method: 'DELETE', cookie: root })
  const delRegionC = await call(base, `/api/admin/regions/${regionC.id}`, { method: 'DELETE', cookie: root })
  assert.equal(delRegionC.status, 400)
  assert.equal(delRegionC.body.error, 'Сначала удалите сотрудников и отделы этого региона')
})
