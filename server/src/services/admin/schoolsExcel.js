import ExcelJS from 'exceljs'
import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { cleanLabel, optionalLabel, sameText } from '../../domain/text.js'
import { cellText, loadFirstSheet, styleSheet } from '../excelUtils.js'
import { mustRegion } from './scope.js'
import { createDistrict } from './districts.js'
import { createOrganization } from './organizations.js'
import * as districtsRepo from '../../repositories/districts.js'
import * as organizationsRepo from '../../repositories/organizations.js'

const RE_NAME = /^(школа|организация|название|мектеп|ұйым|атауы|name)$/i
const RE_KK = /^(название,?\s*қазақша|қазақша|қазақша\s*атауы|name\s*kk)$/i
const RE_DISTRICT = /^(район|аудан|district)$/i

export const SCHOOL_GROUPS = {
  grades_1_4: true,
  grades_5_9: true,
  grades_10_11: true,
  students: false,
}

function regionOf(actor, regionId) {
  assertRole(actor, 'super', 'regional')
  if (actor.role === 'regional') return actor.regionId
  if (!regionId || typeof regionId !== 'string') fail('Регион не найден', 404)
  return regionId
}

export async function schoolsTemplate(lang = 'ru') {
  const kk = lang === 'kk'
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(kk ? 'Мектептер' : 'Школы')
  sheet.columns = kk
    ? [
        { header: 'Мектеп', width: 42 },
        { header: 'Қазақша атауы', width: 42 },
        { header: 'Аудан', width: 28 },
      ]
    : [
        { header: 'Школа', width: 42 },
        { header: 'Название, қазақша', width: 42 },
        { header: 'Район', width: 28 },
      ]
  sheet.addRow(kk
    ? ['№3 мектеп', '№3 мектеп', 'Бейнеу ауданы']
    : ['Школа №3', '№3 мектеп', 'Бейнеуский район'])
  styleSheet(sheet)
  return workbook.xlsx.writeBuffer()
}

function columnOf(cells, pattern) {
  for (let index = 1; index < cells.length; index += 1) {
    if (pattern.test(cells[index] || '')) return index
  }
  return 0
}

function readRows(sheet) {
  const rows = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const cells = []
    let filled = false
    const width = Math.max(row.cellCount || 0, 4)
    for (let col = 1; col <= width; col += 1) {
      const text = cellText(row.getCell(col).value)
      cells[col] = text
      if (text) filled = true
    }
    if (filled) rows.push({ line: row.number, cells })
  })
  return rows
}

async function districtIdFor(actor, regionId, districts, label) {
  const name = String(label || '').trim()
  if (!name) return null
  const found = districts.find((row) => sameText(row.name, name) || (row.name_kk && sameText(row.name_kk, name)))
  if (found) return found.id
  const created = await createDistrict(actor, { regionId, name })
  districts.push({ id: created.id, name: created.name, name_kk: created.nameKk || '' })
  return created.id
}

export async function importSchools(actor, buffer, requestedRegionId) {
  const regionId = regionOf(actor, requestedRegionId)
  await mustRegion(regionId)
  const sheet = await loadFirstSheet(buffer, { emptyMessage: 'Файл пустой' })
  const rows = readRows(sheet)
  if (!rows.length) fail('В файле нет школ')
  if (rows.length > 1001) fail('В файле больше 1000 школ')

  let nameCol = 1
  let kkCol = 2
  let districtCol = 3
  let start = 0
  const header = columnOf(rows[0].cells, RE_NAME)
  if (header) {
    nameCol = header
    kkCol = columnOf(rows[0].cells, RE_KK)
    districtCol = columnOf(rows[0].cells, RE_DISTRICT)
    start = 1
  }
  if (start >= rows.length) fail('В файле нет школ')

  const districts = await districtsRepo.listDistrictNames(regionId)
  const existing = await organizationsRepo.listOrganizationNames(regionId)
  const known = new Set(existing.map((row) => row.name.toLocaleLowerCase('ru')))
  let created = 0
  let skipped = 0
  const errors = []

  for (const row of rows.slice(start)) {
    const rawName = row.cells[nameCol] || ''
    if (!rawName) continue
    let name
    try {
      name = cleanLabel(rawName, 2, 120, 'Название организации')
    } catch (error) {
      errors.push({ line: row.line, message: error.message })
      continue
    }
    const key = name.toLocaleLowerCase('ru')
    if (known.has(key) || existing.some((item) => sameText(item.name, name))) {
      skipped += 1
      continue
    }
    let nameKk = ''
    if (kkCol && row.cells[kkCol]) {
      try {
        nameKk = optionalLabel(row.cells[kkCol], 120, 'Название организации')
      } catch (error) {
        errors.push({ line: row.line, message: error.message })
        continue
      }
    }
    try {
      const districtId = districtCol
        ? await districtIdFor(actor, regionId, districts, row.cells[districtCol])
        : null
      if ((await districtsRepo.countDistricts(regionId)) > 0 && !districtId) {
        fail('Выберите район')
      }
      await createOrganization(actor, {
        regionId,
        name,
        nameKk,
        districtId,
        groups: SCHOOL_GROUPS,
      })
    } catch (error) {
      errors.push({ line: row.line, message: error.message })
      continue
    }
    known.add(key)
    created += 1
  }

  if (!created && !skipped && !errors.length) fail('В файле нет школ')
  return { ok: true, created, skipped, errors }
}
