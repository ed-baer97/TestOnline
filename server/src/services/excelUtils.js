import ExcelJS from 'exceljs'
import { fail } from '../domain/errors.js'
import { cleanText } from '../domain/text.js'
import { inspectZipBuffer } from '../domain/zipGuard.js'

export function cellText(value) {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return cleanText(String(value))
  }
  if (value instanceof Date) return cleanText(value.toLocaleDateString('ru-RU'))
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return cleanText(value.richText.map((part) => part.text || '').join(''))
    if (value.result != null) return cellText(value.result)
    if (typeof value.text === 'string') return cleanText(value.text)
  }
  return ''
}

export function safeExcelText(value) {
  const text = cleanText(value == null ? '' : String(value))
  return /^[=+\-@]/.test(text) ? `'${text}` : text
}

export async function loadFirstSheet(buffer, { emptyMessage = 'Файл пустой' } = {}) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) fail(emptyMessage)
  await inspectZipBuffer(buffer, {
    maxEntries: 1000,
    maxUncompressedBytes: 50 * 1024 * 1024,
    invalidMessage: 'Не удалось прочитать файл. Нужен Excel .xlsx',
  })
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    fail('Не удалось прочитать файл. Нужен Excel .xlsx')
  }
  const sheet = workbook.worksheets[0]
  if (!sheet) fail('В файле нет листа')
  return sheet
}

export function styleSheet(sheet, { freezeHeader = true, autoFilter = false } = {}) {
  const header = sheet.getRow(1)
  header.font = { bold: true }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F4F8' } }
  header.border = { bottom: { style: 'thin', color: { argb: 'FFD0D7DE' } } }
  if (freezeHeader) {
    sheet.views = [{ state: 'frozen', ySplit: 1 }]
  }
  const colCount = sheet.columnCount || sheet.columns?.length || 0
  if (autoFilter && colCount > 0) {
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: colCount },
    }
  }
}

export function sanitizeFilename(name, fallback = 'export') {
  const ascii = String(name || '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return ascii || fallback
}

export function sanitizeSheetName(name, fallback = 'Данные') {
  const cleaned = cleanText(name == null ? '' : String(name))
    .replace(/[*?:\\/[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 31)
    .trim()
  return cleaned || fallback
}

export async function tableWorkbook({ sheetName = 'Данные', columns, rows } = {}) {
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 50) {
    fail('Некорректный список столбцов')
  }
  if (!Array.isArray(rows) || rows.length < 1) {
    fail('Список для выгрузки пуст')
  }
  if (rows.length > 10000) {
    fail('За один раз можно выгрузить до 10000 строк')
  }

  const headers = columns.map((col, index) => safeExcelText(typeof col === 'string' ? col : (col?.label ?? `Колонка ${index + 1}`)))
  const widths = headers.map((h) => Math.max(12, Math.min(48, h.length + 4)))

  const normalizedRows = rows.map((row) => {
    const cells = Array.isArray(row) ? row : []
    return headers.map((_, colIndex) => {
      const raw = cells[colIndex]
      if (typeof raw === 'number' && Number.isFinite(raw)) {
        const len = String(raw).length + 3
        if (len > widths[colIndex]) widths[colIndex] = Math.min(48, len)
        return { value: raw, isText: false }
      }
      const text = safeExcelText(raw == null ? '' : String(raw))
      const len = text.length + 3
      if (len > widths[colIndex]) widths[colIndex] = Math.min(48, len)
      return { value: text, isText: /^0\d+$/.test(text) }
    })
  })

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sanitizeSheetName(sheetName, 'Данные'))
  sheet.columns = headers.map((header, index) => ({ header, width: widths[index] }))

  for (const cells of normalizedRows) {
    const row = sheet.addRow(cells.map((cell) => cell.value))
    cells.forEach((cell, idx) => {
      if (cell.isText) row.getCell(idx + 1).numFmt = '@'
    })
  }

  styleSheet(sheet, { freezeHeader: true, autoFilter: true })
  return workbook.xlsx.writeBuffer()
}
