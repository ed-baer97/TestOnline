import crypto from 'node:crypto'
import ExcelJS from 'exceljs'
import { appError } from '../domain/errors.js'
import { cellText, loadFirstSheet, safeExcelText, sanitizeSheetName, styleSheet } from './excelUtils.js'

const THEME = ['FFFFFF', '000000', 'E7E6E6', '44546A', '5B9BD5', 'ED7D31', 'A9D08E', 'FFC000', '4472C4', '70AD47']
const INDEXED = [
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '000000', 'FFFFFF', 'FF0000', '00FF00', '0000FF', 'FFFF00', 'FF00FF', '00FFFF',
  '800000', '008000', '000080', '808000', '800080', '008080', 'C0C0C0', '808080',
  '9999FF', '993366', 'FFFFCC', 'CCFFFF', '660066', 'FF8080', '0066CC', 'CCCCFF',
  '000080', 'FF00FF', 'FFFF00', '00FFFF', '800080', '800000', '008080', '0000FF',
  '00CCFF', 'CCFFFF', 'CCFFCC', 'FFFF99', '99CCFF', 'FF99CC', 'CC99FF', 'FFCC99',
  '3366FF', '33CCCC', '99CC00', 'FFCC00', 'FF9900', 'FF6600', '666699', '969696',
  '003366', '339966', '003300', '333300', '993300', '993366', '333399', '333333',
]

const YELLOW_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } }

function rgbOf(hex) {
  const value = String(hex || '').replace(/^#/, '')
  const rgb = value.length === 8 ? value.slice(2) : value
  if (!/^[0-9A-Fa-f]{6}$/.test(rgb)) return null
  return {
    r: Number.parseInt(rgb.slice(0, 2), 16),
    g: Number.parseInt(rgb.slice(2, 4), 16),
    b: Number.parseInt(rgb.slice(4, 6), 16),
  }
}

function tintChannel(channel, tint) {
  if (tint < 0) return Math.round(channel * (1 + tint))
  return Math.round(channel * (1 - tint) + 255 * tint)
}

function paint(color) {
  if (!color || color.indexed === 64 || color.indexed === 65) return null
  if (color.argb || color.rgb) return rgbOf(color.argb || color.rgb)
  if (typeof color.theme === 'number') {
    const base = rgbOf(THEME[color.theme]) || { r: 0, g: 0, b: 255 }
    if (!color.tint) return base
    const tint = Math.min(1, Math.max(-1, color.tint))
    return {
      r: tintChannel(base.r, tint),
      g: tintChannel(base.g, tint),
      b: tintChannel(base.b, tint),
    }
  }
  if (typeof color.indexed === 'number') return rgbOf(INDEXED[color.indexed]) || { r: 0, g: 0, b: 255 }
  return null
}

function isWhite(rgb) {
  return rgb.r >= 250 && rgb.g >= 250 && rgb.b >= 250
}

export function isHighlighted(cell) {
  const fill = cell?.fill
  if (!fill) return false
  if (fill.type === 'pattern' && (!fill.pattern || fill.pattern === 'none')) return false
  if (fill.type === 'gradient') return true
  const rgb = paint(fill.fgColor) || paint(fill.bgColor)
  if (!rgb) return false
  return !isWhite(rgb)
}

export async function templateWorkbook(lang = 'ru') {
  const kk = lang === 'kk'
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(kk ? 'Сұрақтар' : 'Вопросы')
  sheet.columns = kk
    ? [
        { header: 'Сұрақ', width: 42 },
        { header: 'Нұсқа 1', width: 24 },
        { header: 'Нұсқа 2', width: 24 },
        { header: 'Нұсқа 3', width: 24 },
        { header: 'Нұсқа 4', width: 28 },
      ]
    : [
        { header: 'Вопрос', width: 42 },
        { header: 'Вариант 1', width: 24 },
        { header: 'Вариант 2', width: 24 },
        { header: 'Вариант 3', width: 24 },
        { header: 'Вариант 4', width: 28 },
      ]
  const samples = kk
    ? [
        ['Қазақстанның астанасы қай қала?', 'Астана', 'Алматы', 'Шымкент', 'Ақтау'],
        ['7 × 8 нешеге тең?', '56', '54', '64', '48'],
      ]
    : [
        ['Столица Франции?', 'Париж', 'Рим', 'Берлин', 'Мадрид'],
        ['Сколько будет 7 × 8?', '56', '54', '64', '48'],
      ]
  for (const values of samples) {
    const row = sheet.addRow(values)
    row.getCell(2).fill = YELLOW_FILL
  }
  sheet.getRow(1).font = { bold: true }
  return workbook.xlsx.writeBuffer()
}

export async function questionsFromXlsx(buffer, { maxQuestions = 50, includeTimeLimit = true } = {}) {
  const sheet = await loadFirstSheet(buffer)

  const questions = []
  let headerSkipped = false
  sheet.eachRow({ includeEmpty: false }, (row) => {
    if (questions.length > maxQuestions) return
    const text = cellText(row.getCell(1).value)
    const options = []
    let correctIndex = -1
    let marks = 0
    const last = Math.min(Math.max(row.cellCount, 1), 8)
    for (let col = 2; col <= last; col += 1) {
      const cell = row.getCell(col)
      const optionText = cellText(cell.value)
      if (!optionText) continue
      if (isHighlighted(cell)) {
        marks += 1
        correctIndex = options.length
      }
      options.push({ text: optionText })
    }
    if (!text && options.length === 0) return
    if (!headerSkipped && questions.length === 0 && /^(вопрос|question|сұрақ)$/i.test(text) && marks === 0) {
      headerSkipped = true
      return
    }
    const label = `Строка ${row.number}`
    if (text.length < 2 || text.length > 200) throw appError(`${label}: вопрос от 2 до 200 символов`)
    if (options.length < 2 || options.length > 4) throw appError(`${label}: нужно от 2 до 4 вариантов`)
    if (marks === 0) throw appError(`${label}: залейте правильный ответ цветом, отличным от белого`)
    if (marks > 1) throw appError(`${label}: цветом можно отметить только один ответ`)
    const question = {
      id: crypto.randomUUID(),
      text,
      options,
      correctIndex,
    }
    if (includeTimeLimit) question.timeLimit = 20
    questions.push(question)
  })

  if (questions.length < 1) throw appError('В файле нет вопросов')
  if (questions.length > maxQuestions) throw appError(`Максимум ${maxQuestions} вопросов`)
  return questions
}

export async function quizToXlsx(quiz, lang = 'ru') {
  const kk = lang === 'kk'
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sanitizeSheetName(quiz?.title, kk ? 'Сұрақтар' : 'Вопросы'))
  sheet.columns = kk
    ? [
        { header: 'Сұрақ', width: 44 },
        { header: 'Нұсқа 1', width: 24 },
        { header: 'Нұсқа 2', width: 24 },
        { header: 'Нұсқа 3', width: 24 },
        { header: 'Нұсқа 4', width: 24 },
      ]
    : [
        { header: 'Вопрос', width: 44 },
        { header: 'Вариант 1', width: 24 },
        { header: 'Вариант 2', width: 24 },
        { header: 'Вариант 3', width: 24 },
        { header: 'Вариант 4', width: 24 },
      ]
  for (const question of quiz?.questions || []) {
    const options = Array.isArray(question.options) ? question.options : []
    const row = sheet.addRow([
      safeExcelText(question.text),
      ...options.map((option) => safeExcelText(option?.text || '')),
    ])
    const correctIndex = Number(question.correctIndex)
    if (Number.isInteger(correctIndex) && correctIndex >= 0 && correctIndex < options.length) {
      row.getCell(correctIndex + 2).fill = YELLOW_FILL
    }
  }
  sheet.getRow(1).font = { bold: true }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]
  return workbook.xlsx.writeBuffer()
}

function formatStatsDate(value, kk) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(kk ? 'kk-KZ' : 'ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

export async function quizStatsToXlsx(stats, lang = 'ru') {
  const kk = lang === 'kk'
  const workbook = new ExcelJS.Workbook()

  const runsSheet = workbook.addWorksheet(kk ? 'Іске қосулар' : 'Запуски')
  runsSheet.columns = kk
    ? [
        { header: 'Күні', width: 20 },
        { header: 'Қолжетімділік', width: 16 },
        { header: 'Код', width: 12 },
        { header: 'Қатысушылар', width: 16 },
        { header: 'Орташа ұпай', width: 16 },
        { header: 'Ең жоғары ұпай', width: 18 },
      ]
    : [
        { header: 'Дата', width: 20 },
        { header: 'Доступ', width: 16 },
        { header: 'Код', width: 12 },
        { header: 'Участников', width: 16 },
        { header: 'Средний балл', width: 16 },
        { header: 'Лучший балл', width: 18 },
      ]

  const playersSheet = workbook.addWorksheet(kk ? 'Қатысушылар' : 'Участники')
  playersSheet.columns = kk
    ? [
        { header: 'Іске қосу күні', width: 20 },
        { header: 'Код', width: 12 },
        { header: 'Орын', width: 10 },
        { header: 'Қатысушы', width: 28 },
        { header: 'Ұпай', width: 12 },
        { header: 'Дұрыс', width: 12 },
        { header: 'Қате', width: 12 },
      ]
    : [
        { header: 'Дата запуска', width: 20 },
        { header: 'Код', width: 12 },
        { header: 'Место', width: 10 },
        { header: 'Участник', width: 28 },
        { header: 'Баллы', width: 12 },
        { header: 'Верных', width: 12 },
        { header: 'Ошибок', width: 12 },
      ]

  for (const session of stats?.sessions || []) {
    const when = formatStatsDate(session.startedAt || session.finishedAt, kk)
    const access = session.access === 'private'
      ? (kk ? 'Жеке' : 'Приватный')
      : (kk ? 'Ашық' : 'Публичный')
    const code = String(session.code || '')
    const runRow = runsSheet.addRow([
      when,
      access,
      code,
      Number(session.playerCount || 0),
      session.averageScore == null ? '' : Number(session.averageScore),
      session.topScore == null ? '' : Number(session.topScore),
    ])
    runRow.getCell(3).numFmt = '@'

    for (const player of session.players || []) {
      const hasAnswers = Array.isArray(player.answers)
      const right = hasAnswers ? player.answers.filter((item) => item.ok).length : ''
      const wrong = hasAnswers ? player.answers.length - right : ''
      const playerRow = playersSheet.addRow([
        when,
        code,
        player.rank == null ? '' : Number(player.rank),
        safeExcelText(player.name || ''),
        Number(player.score || 0),
        right,
        wrong,
      ])
      playerRow.getCell(2).numFmt = '@'
    }
  }

  const questionsSheet = workbook.addWorksheet(kk ? 'Сұрақтар' : 'Вопросы')
  questionsSheet.columns = kk
    ? [
        { header: 'Сұрақ', width: 46 },
        { header: 'Жауаптар', width: 14 },
        { header: 'Дұрыс', width: 14 },
        { header: 'Дұрыс үлесі (%)', width: 18 },
      ]
    : [
        { header: 'Вопрос', width: 46 },
        { header: 'Ответов', width: 14 },
        { header: 'Верных', width: 14 },
        { header: 'Доля верных (%)', width: 18 },
      ]

  for (const question of stats?.questions || []) {
    questionsSheet.addRow([
      safeExcelText(question.text || ''),
      Number(question.total || 0),
      Number(question.correct || 0),
      question.rate == null ? '' : Number(question.rate),
    ])
  }

  styleSheet(runsSheet, { freezeHeader: true, autoFilter: true })
  styleSheet(playersSheet, { freezeHeader: true, autoFilter: true })
  styleSheet(questionsSheet, { freezeHeader: true, autoFilter: true })
  return workbook.xlsx.writeBuffer()
}
