import crypto from 'node:crypto'
import ExcelJS from 'exceljs'
import { assertRole } from '../../domain/access.js'
import { allocateUniqueLogin, generatePassword, loginBaseFromName, normalizeAccount, parseFioLines } from '../../domain/accounts.js'
import { fail } from '../../domain/errors.js'
import { cleanText } from '../../domain/text.js'
import { hashPasswordBulk } from '../../infrastructure/passwords.js'
import * as employeeGroupsRepo from '../../repositories/employeeGroups.js'
import * as usersRepo from '../../repositories/users.js'
import { allocateAccountWithRetry } from '../accounts.js'
import { cellText, loadFirstSheet, safeExcelText, styleSheet } from '../excelUtils.js'
import { resolveEmployeeGroup } from './employees.js'
import { invalidateStatsCache } from './platformStats.js'

function actorRegion(actor) {
  assertRole(actor, 'regional')
  if (!actor.regionId) fail('Недостаточно прав', 403)
  return actor.regionId
}

export async function employeesTemplate(mode = 'full', lang = 'ru') {
  const kk = lang === 'kk'
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(kk ? 'Қызметкерлер' : 'Сотрудники')
  if (mode === 'fio') {
    sheet.columns = [{ header: kk ? 'Аты-жөні' : 'ФИО', width: 38 }]
    if (kk) {
      sheet.addRow(['Қасымова Аида Серікқызы'])
      sheet.addRow(['Сейітов Нұрлан Абайұлы'])
    } else {
      sheet.addRow(['Иванов Иван Иванович'])
      sheet.addRow(['Қасымова Аида Серікқызы'])
    }
  } else {
    sheet.columns = kk
      ? [
          { header: 'Бөлім', width: 24 },
          { header: 'Аты-жөні', width: 32 },
          { header: 'Логин', width: 22 },
          { header: 'Құпия сөз', width: 18 },
        ]
      : [
          { header: 'Отдел', width: 24 },
          { header: 'ФИО', width: 32 },
          { header: 'Логин', width: 22 },
          { header: 'Пароль', width: 18 },
        ]
    if (kk) {
      sheet.addRow(['Жалпы бөлім', 'Арман Серіков', '', ''])
      sheet.addRow(['', 'Аида Нұрланова', 'aida.n', ''])
    } else {
      sheet.addRow(['Общий отдел', 'Арман Сериков', '', ''])
      sheet.addRow(['', 'Аида Нурланова', 'aida.n', ''])
    }
  }
  sheet.getRow(1).font = { bold: true }
  return workbook.xlsx.writeBuffer()
}

const RE_GROUP = /^(отдел|группа|подразделение|бөлім|топ|department|group)$/i
const RE_LAST = /^(фамилия|тегі|surname|last\s*name)$/i
const RE_FIRST = /^(имя|аты|есімі?|first\s*name)$/i
const RE_MIDDLE = /^(отчество|әкесінің\s+аты|patronymic|middle\s*name)$/i
const RE_FIO = /^(ф\.?\s*и\.?\s*о\.?|имя|фамилия\s+и\s+имя|фамилия\s+имя(?:\s+отчество)?|сотрудник|қызметкер|участник|аты[\s-]*жөні|толық\s+аты[\s-]*жөні|есімі?|name|full\s*name)$/i
const RE_LOGIN = /^(логин|login|username)$/i
const RE_PASS = /^(пароль|құпия\s*сөз|password)$/i
const RE_INDEX = /^(№|#|n|no|п\/п|№\s*п\/п|рет\s*саны)$/i

function collectRows(sheet) {
  const items = []
  sheet.eachRow({ includeEmpty: false }, (row) => {
    const maxCol = Math.max(row.cellCount || 0, 8)
    const cells = []
    let hasValue = false
    for (let col = 1; col <= maxCol; col += 1) {
      const text = cellText(row.getCell(col).value)
      cells[col] = text
      if (text) hasValue = true
    }
    if (hasValue) items.push({ number: row.number, cells })
  })
  return items
}

function detectColumns(rawRows) {
  const first = rawRows[0]
  let groupCol = null
  let fioCol = null
  let lastCol = null
  let firstCol = null
  let middleCol = null
  let loginCol = null
  let passCol = null

  for (let col = 1; col < first.cells.length; col += 1) {
    const text = first.cells[col]
    if (!text || RE_INDEX.test(text)) continue
    if (!groupCol && RE_GROUP.test(text)) groupCol = col
    else if (!lastCol && RE_LAST.test(text)) lastCol = col
    else if (!firstCol && RE_FIRST.test(text)) firstCol = col
    else if (!middleCol && RE_MIDDLE.test(text)) middleCol = col
    else if (!fioCol && RE_FIO.test(text)) fioCol = col
    else if (!loginCol && RE_LOGIN.test(text)) loginCol = col
    else if (!passCol && RE_PASS.test(text)) passCol = col
  }

  const isHeader = Boolean(groupCol || fioCol || lastCol || loginCol || passCol)
  if (isHeader) {
    if (lastCol) {
      fioCol = null
    } else if (!fioCol && firstCol) {
      fioCol = firstCol
      firstCol = null
    }
    if (!fioCol && !lastCol) fail('В файле не найден столбец с ФИО')
    return {
      headerRowNumber: first.number,
      groupCol,
      fioCol,
      lastCol,
      firstCol,
      middleCol,
      loginCol,
      passCol,
    }
  }

  const onlyCol1 = rawRows.every((row) => Boolean(row.cells[1]) && row.cells.slice(2).every((v) => !v))
  if (onlyCol1) {
    return { headerRowNumber: null, groupCol: null, fioCol: 1, lastCol: null, firstCol: null, middleCol: null, loginCol: null, passCol: null }
  }
  const indexedCol2 = rawRows.every((row) => /^\d+\.?$/.test(row.cells[1] || '') && Boolean(row.cells[2]) && row.cells.slice(3).every((v) => !v))
  if (indexedCol2) {
    return { headerRowNumber: null, groupCol: null, fioCol: 2, lastCol: null, firstCol: null, middleCol: null, loginCol: null, passCol: null }
  }

  return { headerRowNumber: null, groupCol: 1, fioCol: 2, lastCol: null, firstCol: null, middleCol: null, loginCol: 3, passCol: 4 }
}

function readRowName(cells, columns) {
  if (columns.lastCol) {
    return cleanText([
      cells[columns.lastCol],
      columns.firstCol ? cells[columns.firstCol] : '',
      columns.middleCol ? cells[columns.middleCol] : '',
    ].filter(Boolean).join(' '))
  }
  return cleanText(columns.fioCol ? cells[columns.fioCol] : '')
}

async function insertAutoEmployeeWithRetry(row, passwordHash, createdAt, regionId, reserved) {
  const id = crypto.randomUUID()
  try {
    await usersRepo.insertEmployee({
      id,
      login: row.login,
      passwordHash,
      createdAt,
      displayName: row.displayName,
      regionId,
      employeeGroupId: row.group?.id || null,
    })
    return { id, displayName: row.displayName, login: row.login, password: row.password, groupName: row.group?.name || '' }
  } catch (error) {
    if (!usersRepo.isLoginTaken(error)) throw error
  }

  const freshTaken = await usersRepo.findTakenLoginsByPrefixes([row.loginBase])
  for (const item of freshTaken) reserved.add(item)

  return allocateAccountWithRetry(row.loginBase, async (nextLogin) => {
    const nextId = crypto.randomUUID()
    await usersRepo.insertEmployee({
      id: nextId,
      login: nextLogin,
      passwordHash,
      createdAt,
      displayName: row.displayName,
      regionId,
      employeeGroupId: row.group?.id || null,
    })
    return { id: nextId, displayName: row.displayName, login: nextLogin, password: row.password, groupName: row.group?.name || '' }
  }, reserved)
}

async function insertEmployeeBatch(regionId, rows, errors, emptyMessage = 'В файле нет сотрудников') {
  if (rows.length > 5000) fail('За один раз можно загрузить до 5000 сотрудников')
  if (!rows.length) {
    if (errors.length) return { created: 0, employees: [], errors }
    fail(emptyMessage)
  }

  const explicitLower = []
  const autoBases = []
  const baseCount = new Map()
  for (const row of rows) {
    if (row.autoLogin) {
      autoBases.push(row.loginBase)
      baseCount.set(row.loginBase, (baseCount.get(row.loginBase) || 0) + 1)
    } else {
      explicitLower.push(row.login.toLowerCase())
    }
  }

  const taken = await usersRepo.findTakenLogins([...new Set([...explicitLower, ...autoBases])])
  const reserved = new Set(taken)
  for (const row of rows) {
    if (row.autoLogin) continue
    const lower = row.login.toLowerCase()
    if (taken.has(lower)) {
      row.rejected = true
      errors.push(`Логин «${row.login}» уже занят`)
    } else {
      reserved.add(lower)
    }
  }

  const prefixBases = [...new Set(autoBases.filter((base) => reserved.has(base) || (baseCount.get(base) || 0) > 1))]
  if (prefixBases.length) {
    const prefixTaken = await usersRepo.findTakenLoginsByPrefixes(prefixBases)
    for (const item of prefixTaken) reserved.add(item)
  }

  const fresh = []
  for (const row of rows) {
    if (row.rejected) continue
    if (row.autoLogin) row.login = allocateUniqueLogin(row.loginBase, reserved)
    fresh.push(row)
  }

  const created = []
  const now = new Date().toISOString()
  for (let start = 0; start < fresh.length; start += 100) {
    const chunk = fresh.slice(start, start + 100)
    const hashes = await Promise.all(chunk.map((row) => hashPasswordBulk(row.password)))
    const batch = []
    chunk.forEach((row, index) => {
      const id = crypto.randomUUID()
      batch.push({ id, login: row.login, passwordHash: hashes[index], createdAt: now, displayName: row.displayName, regionId, employeeGroupId: row.group?.id || null })
      created.push({ id, displayName: row.displayName, login: row.login, password: row.password, groupName: row.group?.name || '' })
    })
    try {
      await usersRepo.insertEmployees(batch)
    } catch (error) {
      if (!usersRepo.isLoginTaken(error)) throw error
      created.splice(created.length - chunk.length, chunk.length)
      for (const [index, row] of chunk.entries()) {
        if (row.autoLogin) {
          const item = await insertAutoEmployeeWithRetry(row, hashes[index], now, regionId, reserved)
          if (item) created.push(item)
          continue
        }
        const id = crypto.randomUUID()
        try {
          await usersRepo.insertEmployee({ id, login: row.login, passwordHash: hashes[index], createdAt: now, displayName: row.displayName, regionId, employeeGroupId: row.group?.id || null })
          created.push({ id, displayName: row.displayName, login: row.login, password: row.password, groupName: row.group?.name || '' })
        } catch (inner) {
          if (!usersRepo.isLoginTaken(inner)) throw inner
          errors.push(`Логин «${row.login}» уже занят`)
        }
      }
    }
  }
  if (created.length) invalidateStatsCache()
  return { created: created.length, employees: created, errors }
}

export async function importEmployees(actor, buffer, options = {}) {
  const regionId = actorRegion(actor)
  const sheet = await loadFirstSheet(buffer)
  const groups = await employeeGroupsRepo.listGroups(regionId)
  const byName = new Map()
  for (const group of groups) {
    for (const key of [group.name, group.nameKk]) {
      if (!key) continue
      byName.set(key.toLowerCase(), group)
    }
  }

  const defaultGroup = options?.employeeGroupId ? await resolveEmployeeGroup(regionId, options.employeeGroupId) : null

  const rawRows = collectRows(sheet)
  if (!rawRows.length) fail('В файле нет сотрудников')
  const columns = detectColumns(rawRows)

  const rows = []
  const errors = []
  const seenLogins = new Set()
  for (const row of rawRows) {
    if (row.number === columns.headerRowNumber) continue
    const groupName = columns.groupCol ? (row.cells[columns.groupCol] || '') : ''
    const displayName = readRowName(row.cells, columns)
    const rawLogin = columns.loginCol ? (row.cells[columns.loginCol] || '') : ''
    const rawPassword = columns.passCol ? (row.cells[columns.passCol] || '') : ''
    if (!groupName && !displayName && !rawLogin && !rawPassword) continue
    const label = `Строка ${row.number}`

    let group = defaultGroup
    if (groupName) {
      const matched = byName.get(groupName.toLowerCase())
      if (!matched) {
        errors.push(`${label}: отдел «${groupName}» не найден`)
        continue
      }
      group = matched
    }

    if (displayName.length < 2 || displayName.length > 80) {
      errors.push(`${label}: имя от 2 до 80 символов`)
      continue
    }

    if (rawPassword && (rawPassword.length < 6 || rawPassword.length > 72)) {
      errors.push(`${label}: Пароль от 6 до 72 символов`)
      continue
    }
    const password = rawPassword || generatePassword()

    if (rawLogin) {
      let account
      try {
        account = normalizeAccount({ login: rawLogin, password })
      } catch (error) {
        errors.push(`${label}: ${error.message}`)
        continue
      }
      const lower = account.login.toLowerCase()
      if (seenLogins.has(lower)) {
        errors.push(`${label}: логин «${account.login}» повторяется в файле`)
        continue
      }
      seenLogins.add(lower)
      rows.push({ autoLogin: false, group, displayName, login: account.login, loginBase: null, password: account.password })
    } else {
      rows.push({ autoLogin: true, group, displayName, login: null, loginBase: loginBaseFromName(displayName), password })
    }
  }

  return insertEmployeeBatch(regionId, rows, errors)
}

export async function importEmployeesList(actor, input) {
  const regionId = actorRegion(actor)
  const group = await resolveEmployeeGroup(regionId, input?.employeeGroupId)
  const source = Array.isArray(input?.names) ? input.names : String(input?.text || '')
  const lines = parseFioLines(source)
  if (lines.length > 5000) fail('За один раз можно загрузить до 5000 сотрудников')
  if (!lines.length) fail('Введите хотя бы одно ФИО')

  const rows = []
  const errors = []
  for (const line of lines) {
    if (line.displayName.length < 2 || line.displayName.length > 80) {
      errors.push(`Строка ${line.lineNumber}: имя от 2 до 80 символов`)
      continue
    }
    rows.push({
      autoLogin: true,
      group,
      displayName: line.displayName,
      login: null,
      loginBase: loginBaseFromName(line.displayName),
      password: generatePassword(),
    })
  }
  return insertEmployeeBatch(regionId, rows, errors, 'Введите хотя бы одно ФИО')
}

export async function exportEmployeesWorkbook(actor, input) {
  actorRegion(actor)
  const list = input?.employees
  if (!Array.isArray(list) || !list.length) fail('Список для выгрузки пуст')
  if (list.length > 5000) fail('За один раз можно выгрузить до 5000 строк')
  const kk = input?.lang === 'kk'
  const regionName = cleanText(input?.regionName)
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(kk ? 'Логиндер мен құпия сөздер' : 'Логины и пароли')
  const columns = []
  if (regionName) columns.push({ header: kk ? 'Өңір' : 'Регион', width: 28 })
  columns.push(
    { header: kk ? 'Бөлім' : 'Отдел', width: 24 },
    { header: kk ? 'Аты-жөні' : 'ФИО', width: 34 },
    { header: 'Логин', width: 24 },
    { header: kk ? 'Құпия сөз' : 'Пароль', width: 18 },
  )
  sheet.columns = columns

  const loginCol = regionName ? 4 : 3
  const passCol = regionName ? 5 : 4
  for (const item of list) {
    const values = []
    if (regionName) values.push(safeExcelText(regionName))
    values.push(
      safeExcelText(item?.groupName || ''),
      safeExcelText(item?.displayName || ''),
      cleanText(item?.login || ''),
      String(item?.password ?? ''),
    )
    const row = sheet.addRow(values)
    row.getCell(loginCol).numFmt = '@'
    row.getCell(passCol).numFmt = '@'
  }
  sheet.getRow(1).font = { bold: true }
  return workbook.xlsx.writeBuffer()
}

export async function exportExistingEmployees(actor, query = {}) {
  const regionId = actorRegion(actor)
  const groupId = typeof query.groupId === 'string' && query.groupId ? query.groupId : null
  const search = cleanText(query.search)
  const kk = query.lang === 'kk'
  const rows = await usersRepo.listEmployees({ regionId, groupId, search }, { limit: 10000, offset: 0 })
  if (!rows.length) fail('Список для выгрузки пуст')

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(kk ? 'Қызметкерлер' : 'Сотрудники')
  sheet.columns = [
    { header: kk ? 'Бөлім' : 'Отдел', width: 24 },
    { header: kk ? 'Аты-жөні' : 'ФИО', width: 34 },
    { header: 'Логин', width: 24 },
  ]

  for (const item of rows) {
    const row = sheet.addRow([
      safeExcelText(kk ? (item.group_name_kk || item.group_name || '') : (item.group_name || item.group_name_kk || '')),
      safeExcelText(item.display_name || item.login),
      cleanText(item.login || ''),
    ])
    row.getCell(3).numFmt = '@'
  }
  styleSheet(sheet, { freezeHeader: true, autoFilter: true })
  return workbook.xlsx.writeBuffer()
}
