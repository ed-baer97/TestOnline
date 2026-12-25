import crypto from 'node:crypto'
import { assertRole } from '../../domain/access.js'
import { generatePassword, loginBaseFromName, readPassword } from '../../domain/accounts.js'
import { fail } from '../../domain/errors.js'
import { cleanLabel, cleanText, optionalLabel, sameText } from '../../domain/text.js'
import * as employeeGroupsRepo from '../../repositories/employeeGroups.js'
import * as usersRepo from '../../repositories/users.js'
import { allocateAccountWithRetry, changePassword, clearUserCache, createAccount, invalidateUserCache, profile } from '../accounts.js'
import { invalidateStatsCache } from './platformStats.js'

const EMPLOYEES_PAGE = 100

function actorRegion(actor) {
  assertRole(actor, 'regional')
  if (!actor.regionId) fail('Недостаточно прав', 403)
  return actor.regionId
}

async function assertUniqueGroup(regionId, name, nameKk, exceptId = '') {
  const rows = await employeeGroupsRepo.listGroupNames(regionId)
  if (rows.some((row) => row.id !== exceptId && (sameText(row.name, name) || (nameKk && row.name_kk && sameText(row.name_kk, nameKk))))) {
    fail('Такой отдел уже есть', 409)
  }
}

export async function resolveEmployeeGroup(regionId, groupId) {
  const id = typeof groupId === 'string' ? groupId.trim() : ''
  if (!id) return null
  const group = await employeeGroupsRepo.findGroup(id, regionId)
  if (!group) fail('Отдел не найден', 404)
  return group
}

export async function listEmployeeGroups(actor) {
  const regionId = actorRegion(actor)
  return employeeGroupsRepo.listGroups(regionId)
}

export async function createEmployeeGroup(actor, input) {
  const regionId = actorRegion(actor)
  const name = cleanLabel(input?.name, 2, 80, 'Название отдела')
  const nameKk = optionalLabel(input?.nameKk, 80, 'Название отдела')
  await assertUniqueGroup(regionId, name, nameKk)
  const id = crypto.randomUUID()
  await employeeGroupsRepo.insertGroup({
    id,
    regionId,
    name,
    nameKk,
    createdAt: new Date().toISOString(),
  })
  invalidateStatsCache()
  return employeeGroupsRepo.findGroup(id, regionId)
}

export async function updateEmployeeGroup(actor, id, input) {
  const regionId = actorRegion(actor)
  const current = await employeeGroupsRepo.findGroup(id, regionId)
  if (!current) fail('Отдел не найден', 404)
  const name = cleanLabel(input?.name, 2, 80, 'Название отдела')
  const nameKk = input?.nameKk == null ? current.nameKk : optionalLabel(input.nameKk, 80, 'Название отдела')
  await assertUniqueGroup(regionId, name, nameKk, id)
  await employeeGroupsRepo.updateGroup(id, { name, nameKk })
  clearUserCache()
  invalidateStatsCache()
  return employeeGroupsRepo.findGroup(id, regionId)
}

export async function deleteEmployeeGroup(actor, id) {
  const regionId = actorRegion(actor)
  const current = await employeeGroupsRepo.findGroup(id, regionId)
  if (!current) fail('Отдел не найден', 404)
  const employees = await usersRepo.countEmployeesInGroup(id)
  if (employees) fail('В отделе есть сотрудники. Сначала переведите или удалите их')
  await employeeGroupsRepo.deleteGroup(id)
  clearUserCache()
  invalidateStatsCache()
}

function mapEmployee(row) {
  return {
    id: row.id,
    login: row.login,
    displayName: row.display_name || row.login,
    employeeGroupId: row.employee_group_id || null,
    groupName: row.group_name || '',
    groupNameKk: row.group_name_kk || '',
  }
}

export async function listEmployees(actor, query = {}) {
  const regionId = actorRegion(actor)
  const limit = Math.min(500, Math.max(1, Number(query.limit) || EMPLOYEES_PAGE))
  const offset = Math.max(0, Number(query.offset) || 0)
  const groupId = typeof query.groupId === 'string' && query.groupId ? query.groupId : null
  const search = cleanText(query.search)
  const filter = { regionId, groupId, search }
  const total = await usersRepo.countEmployees(filter)
  const rows = await usersRepo.listEmployees(filter, { limit, offset })
  return { employees: rows.map(mapEmployee), total, offset, limit }
}

async function createEmployeeWithAutoLogin({ password, displayName, regionId, employeeGroupId }) {
  const base = loginBaseFromName(displayName)
  return allocateAccountWithRetry(base, (login) => createAccount({
    role: 'employee',
    login,
    password,
    displayName,
    regionId,
    employeeGroupId,
  }))
}

export async function createEmployee(actor, input) {
  const regionId = actorRegion(actor)
  const group = await resolveEmployeeGroup(regionId, input?.employeeGroupId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  const rawLogin = cleanText(input?.login)
  const rawPassword = input?.password == null ? '' : String(input.password)
  const autoPassword = rawPassword === ''
  const password = autoPassword ? generatePassword() : rawPassword
  if (!autoPassword) readPassword(password)
  const user = rawLogin
    ? await createAccount({
        role: 'employee',
        login: rawLogin,
        password,
        displayName,
        regionId,
        employeeGroupId: group?.id || null,
      })
    : await createEmployeeWithAutoLogin({ password, displayName, regionId, employeeGroupId: group?.id || null })
  invalidateStatsCache()
  return {
    ...user,
    groupName: group?.name || '',
    groupNameKk: group?.nameKk || '',
    ...(autoPassword ? { password } : {}),
  }
}

export async function updateEmployee(actor, id, input) {
  const regionId = actorRegion(actor)
  const current = await usersRepo.findEmployee(id, regionId)
  if (!current) fail('Сотрудник не найден', 404)
  const group = await resolveEmployeeGroup(regionId, input?.employeeGroupId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  const password = readPassword(input?.password)
  await usersRepo.updateEmployee(id, { displayName, employeeGroupId: group?.id || null })
  await changePassword(id, password)
  invalidateUserCache(id)
  invalidateStatsCache()
  const user = await profile(id)
  return {
    ...user,
    groupName: group?.name || '',
    groupNameKk: group?.nameKk || '',
  }
}

export async function deleteEmployee(actor, id) {
  const regionId = actorRegion(actor)
  const changes = await usersRepo.deleteEmployee(id, regionId)
  if (!changes) fail('Сотрудник не найден', 404)
  invalidateUserCache(id)
  invalidateStatsCache()
}
