import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { sanitizeFilename, sanitizeSheetName, tableWorkbook } from '../src/services/excelUtils.js'
import { questionsFromXlsx, quizStatsToXlsx, quizToXlsx, templateWorkbook } from '../src/services/quizExcel.js'

test('tableWorkbook: стили, числа, формульная защита и валидация', async () => {
  await assert.rejects(() => tableWorkbook({ columns: [], rows: [['a']] }), /столбцов/)
  await assert.rejects(() => tableWorkbook({ columns: ['Имя'], rows: [] }), /пуст/)
  await assert.rejects(
    () => tableWorkbook({ columns: ['Имя'], rows: Array.from({ length: 10001 }, () => ['x']) }),
    /до 10000/,
  )

  const buffer = await tableWorkbook({
    sheetName: 'Отчёт: 2026 / [1]',
    columns: ['Регион', 'Количество', 'Код', 'Примечание'],
    rows: [
      ['Мангистау', 42, '00123', '=SUM(1,2)'],
      ['Алматы', 0, '007', '+test'],
    ],
  })
  const book = new ExcelJS.Workbook()
  await book.xlsx.load(buffer)
  const sheet = book.worksheets[0]
  assert.equal(sheet.name, 'Отчёт 2026 1')
  assert.deepEqual(sheet.getRow(1).values.slice(1), ['Регион', 'Количество', 'Код', 'Примечание'])
  assert.equal(sheet.getRow(1).font?.bold, true)
  assert.equal(sheet.getRow(2).getCell(2).value, 42)
  assert.equal(sheet.getRow(2).getCell(3).value, '00123')
  assert.equal(sheet.getRow(2).getCell(3).numFmt, '@')
  assert.equal(sheet.getRow(2).getCell(4).value, "'=SUM(1,2)")
  assert.equal(sheet.getRow(3).getCell(2).value, 0)
  assert.equal(sheet.getRow(3).getCell(4).value, "'+test")

  assert.equal(sanitizeFilename('Отчёт 2026!@#', 'fallback'), '2026')
  assert.equal(sanitizeFilename('!!!', 'fallback'), 'fallback')
  assert.equal(sanitizeSheetName('a*b?c:d/e\\f[g]h'.repeat(5)).length <= 31, true)
})

test('шаблоны вопросов RU/KK и импорт с заголовком «Сұрақ» и ограничением для уроков', async () => {
  const ruTpl = await templateWorkbook('ru')
  const ruQuestions = await questionsFromXlsx(ruTpl)
  assert.equal(ruQuestions.length, 2)
  assert.equal(ruQuestions[0].timeLimit, 20)

  const kkTpl = await templateWorkbook('kk')
  const kkBook = new ExcelJS.Workbook()
  await kkBook.xlsx.load(kkTpl)
  assert.equal(kkBook.worksheets[0].name, 'Сұрақтар')
  assert.deepEqual(kkBook.worksheets[0].getRow(1).values.slice(1), ['Сұрақ', 'Нұсқа 1', 'Нұсқа 2', 'Нұсқа 3', 'Нұсқа 4'])

  const lessonQuestions = await questionsFromXlsx(kkTpl, { maxQuestions: 20, includeTimeLimit: false })
  assert.equal(lessonQuestions.length, 2)
  assert.equal('timeLimit' in lessonQuestions[0], false)

  const bigBook = new ExcelJS.Workbook()
  const bigSheet = bigBook.addWorksheet('Сұрақтар')
  bigSheet.addRow(['Сұрақ', 'А', 'Б'])
  for (let i = 1; i <= 21; i += 1) {
    const row = bigSheet.addRow([`Сұрақ ${i}`, 'Иә', 'Жоқ'])
    row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }
  }
  const bigBuf = Buffer.from(await bigBook.xlsx.writeBuffer())
  await assert.rejects(() => questionsFromXlsx(bigBuf, { maxQuestions: 20, includeTimeLimit: false }), /Максимум 20 вопросов/)
})

test('quizToXlsx: экспорт и обратный импорт (round-trip) для RU и KK', async () => {
  const quiz = {
    title: 'Финансовая безопасность',
    questions: [
      {
        text: 'Что нельзя говорить по телефону?',
        options: [{ text: 'Код из СМС' }, { text: 'Погоду' }, { text: 'Время' }],
        correctIndex: 0,
      },
      {
        text: 'Какой пароль надёжнее?',
        options: [{ text: '123456' }, { text: 'K9#mP2!xQ' }],
        correctIndex: 1,
      },
    ],
  }

  for (const lang of ['ru', 'kk']) {
    const buffer = await quizToXlsx(quiz, lang)
    const parsed = await questionsFromXlsx(buffer)
    assert.equal(parsed.length, 2)
    assert.equal(parsed[0].text, quiz.questions[0].text)
    assert.equal(parsed[0].correctIndex, 0)
    assert.deepEqual(parsed[0].options.map((o) => o.text), ['Код из СМС', 'Погоду', 'Время'])
    assert.equal(parsed[1].correctIndex, 1)
  }
})

test('quizStatsToXlsx: 3 листа (Запуски, Участники, Вопросы) для RU и KK', async () => {
  const stats = {
    title: 'Тест квиз',
    questions: [
      { text: 'Вопрос 1', total: 2, correct: 1, rate: 50 },
    ],
    sessions: [
      {
        id: 's1',
        code: '012345',
        access: 'private',
        startedAt: '2026-12-01T10:00:00.000Z',
        playerCount: 2,
        averageScore: 800,
        topScore: 1000,
        players: [
          { name: 'Алиса', rank: 1, score: 1000, answers: [{ ok: true }] },
          { name: '=Боб', rank: 2, score: 600, answers: [{ ok: false }] },
        ],
      },
    ],
  }

  const ruBook = new ExcelJS.Workbook()
  await ruBook.xlsx.load(await quizStatsToXlsx(stats, 'ru'))
  assert.deepEqual(ruBook.worksheets.map((s) => s.name), ['Запуски', 'Участники', 'Вопросы'])
  assert.equal(ruBook.worksheets[0].getRow(2).getCell(2).value, 'Приватный')
  assert.equal(ruBook.worksheets[0].getRow(2).getCell(3).value, '012345')
  assert.equal(ruBook.worksheets[1].getRow(3).getCell(4).value, "'=Боб")
  assert.equal(ruBook.worksheets[2].getRow(2).getCell(4).value, 50)

  const kkBook = new ExcelJS.Workbook()
  await kkBook.xlsx.load(await quizStatsToXlsx(stats, 'kk'))
  assert.deepEqual(kkBook.worksheets.map((s) => s.name), ['Іске қосулар', 'Қатысушылар', 'Сұрақтар'])
  assert.equal(kkBook.worksheets[0].getRow(2).getCell(2).value, 'Жеке')
})
