import { api } from '../api/index.js'

export function safeCsvCell(value) {
  const raw = String(value ?? '')
  const safe = /^[\t\r=+\-@]/.test(raw) ? `'${raw}` : raw
  return `"${safe.replace(/"/g, '""')}"`
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function downloadCsv(name, columns, rows, lang, t, exportText) {
  const header = columns.map((column) => safeCsvCell(t(column.label))).join(';')
  const lines = rows.map((row) => columns.map((column) => safeCsvCell(exportText(column, row, lang, t))).join(';'))
  const blob = new Blob([`\uFEFF${[header, ...lines].join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
  triggerDownload(blob, `${name}.csv`)
}

export async function downloadExcelTable({ filename, sheetName, columns, rows, lang, t, exportValue }) {
  const payload = {
    filename,
    sheetName: sheetName || filename,
    columns: columns.map((column) => t(column.label)),
    rows: rows.map((row) => columns.map((column) => exportValue(column, row, lang, t))),
  }
  const blob = await api.exportTableExcel(payload)
  triggerDownload(blob, `${filename}.xlsx`)
}

export async function downloadExistingLearnersExcel(params, filename = 'spisok-testiruemyh.xlsx') {
  const blob = await api.exportExistingLearnersExcel(params)
  triggerDownload(blob, filename)
}

export async function downloadExistingEmployeesExcel(params, filename = 'spisok-sotrudnikov.xlsx') {
  const blob = await api.exportExistingEmployeesExcel(params)
  triggerDownload(blob, filename)
}
