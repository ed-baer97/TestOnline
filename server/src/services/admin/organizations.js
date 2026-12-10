import crypto from 'node:crypto'
import { assertRole } from '../../domain/access.js'
import { readPassword } from '../../domain/accounts.js'
import { fail } from '../../domain/errors.js'
import { readGroups } from '../../domain/structure.js'
import { cleanLabel, optionalLabel, sameText } from '../../domain/text.js'
import { districtForOrganization } from './districts.js'
import * as classesRepo from '../../repositories/classes.js'
import * as organizationsRepo from '../../repositories/organizations.js'
import * as tracksRepo from '../../repositories/tracks.js'
import * as usersRepo from '../../repositories/users.js'
import { changePassword, clearUserCache, createAccount, invalidateUserCache, profile } from '../accounts.js'
import { mustOrg, mustRegion, orgInRegion } from './scope.js'
import { invalidateStatsCache } from './platformStats.js'

function actorRegionId(actor, regionId) {
  assertRole(actor, 'regional', 'super')
  if (actor.role === 'regional') return actor.regionId
  if (!regionId || typeof regionId !== 'string') fail('Выберите регион')
  return regionId
}

export async function listOrganizations(actor, regionId = null) {
  const id = actorRegionId(actor, regionId)
  if (actor.role === 'super') await mustRegion(id)
  const rows = await organizationsRepo.listOrganizations(id)
  const ids = rows.map((org) => org.id)
  const learners = await usersRepo.learnerCountsByOrganization(ids)
  const classMap = await classesRepo.classCountsByOrganization(ids)
  const adminMap = await usersRepo.orgAdminCountsByOrganization(ids)
  return rows
    .map((org) => ({
      ...org,
      classes: classMap.get(org.id) || 0,
      learners: learners.get(org.id) || 0,
      admins: adminMap.get(org.id) || 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

async function assertUniqueOrg(regionId, name, nameKk, exceptId) {
  const rows = await organizationsRepo.listOrganizationNames(regionId)
  if (rows.some((row) => row.id !== exceptId && (sameText(row.name, name) || (nameKk && row.name_kk && sameText(row.name_kk, nameKk))))) {
    fail('Такая организация в регионе уже есть', 409)
  }
}

async function assertGroupsFree(orgId, groups) {
  const classes = await classesRepo.listBands(orgId)
  for (const row of classes) {
    if (!groups[row.band]) fail('Нельзя снять группу, в которой уже есть классы')
  }
  const tracks = await tracksRepo.countTracks(orgId)
  if (tracks && !groups.students) fail('Нельзя снять группу, в которой уже есть классы')
}

export async function createOrganization(actor, input) {
  const regionId = actorRegionId(actor, input?.regionId)
  if (actor.role === 'super') await mustRegion(regionId)
  const name = cleanLabel(input?.name, 2, 120, 'Название организации')
  const nameKk = optionalLabel(input?.nameKk, 120, 'Название организации')
  const groups = readGroups(input)
  const districtId = await districtForOrganization(regionId, input?.districtId)
  await assertUniqueOrg(regionId, name, nameKk)
  const id = crypto.randomUUID()
  await organizationsRepo.insertOrganization({
    id,
    regionId,
    name,
    nameKk,
    districtId,
    groups,
    createdAt: new Date().toISOString(),
  })
  invalidateStatsCache()
  return mustOrg(id)
}

export async function updateOrganization(actor, id, input) {
  assertRole(actor, 'regional')
  const current = await orgInRegion(id, actor.regionId)
  const name = cleanLabel(input?.name, 2, 120, 'Название организации')
  const nameKk = input?.nameKk == null ? current.nameKk : optionalLabel(input.nameKk, 120, 'Название организации')
  const groups = readGroups(input)
  const districtId = await districtForOrganization(actor.regionId, input?.districtId ?? current.districtId)
  await assertUniqueOrg(actor.regionId, name, nameKk, id)
  await assertGroupsFree(id, groups)
  await organizationsRepo.updateOrganization(id, { name, nameKk, districtId, groups })
  clearUserCache()
  invalidateStatsCache()
  return mustOrg(id)
}

export async function deleteOrganization(actor, id) {
  assertRole(actor, 'regional', 'super')
  if (actor.role === 'regional') await orgInRegion(id, actor.regionId)
  else await mustOrg(id)
  const admins = await usersRepo.countOrgAdmins(id)
  const classes = await classesRepo.countClasses(id)
  const tracks = await tracksRepo.countTracks(id)
  const learners = await usersRepo.countLearnersInOrganization(id)
  if (admins || classes || tracks || learners) fail('Сначала удалите администраторов, классы и тестируемых')
  await usersRepo.deletePendingOrgRequestsByOrganization(id)
  await organizationsRepo.deleteOrganization(id)
  clearUserCache()
  invalidateStatsCache()
}

export async function listOrgAdmins(actor) {
  assertRole(actor, 'regional')
  const rows = await usersRepo.listOrgAdminsInRegion(actor.regionId)
  return rows
    .map((row) => ({
      id: row.id,
      login: row.login,
      displayName: row.display_name || row.login,
      organizationId: row.organization_id,
      organizationName: row.organization_name,
    }))
    .sort((a, b) => a.organizationName.localeCompare(b.organizationName, 'ru') || a.displayName.localeCompare(b.displayName, 'ru'))
}

export async function createOrgAdmin(actor, input) {
  assertRole(actor, 'regional')
  const org = await orgInRegion(input?.organizationId, actor.regionId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  return createAccount({
    role: 'org',
    login: input?.login,
    password: input?.password,
    displayName,
    organizationId: org.id,
  })
}

export async function updateOrgAdmin(actor, id, input) {
  assertRole(actor, 'regional')
  const current = await usersRepo.findOrgAdminInRegion(id, actor.regionId)
  if (!current) fail('Администратор не найден', 404)
  const org = await orgInRegion(input?.organizationId, actor.regionId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  const password = readPassword(input?.password)
  await usersRepo.updateOrgAdmin(id, { displayName, organizationId: org.id })
  await changePassword(id, password)
  return profile(id)
}

export async function deleteOrgAdmin(actor, id) {
  assertRole(actor, 'regional')
  const current = await usersRepo.findOrgAdminInRegion(id, actor.regionId)
  if (!current) fail('Администратор не найден', 404)
  await usersRepo.deleteUser(id)
  invalidateUserCache(id)
}

export async function listOrgRequests(actor, regionId = null) {
  assertRole(actor, 'regional', 'super')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : (regionId || null)
  const rows = await usersRepo.listPendingOrgRequests(scopedRegionId)
  return rows.map((row) => ({
    id: row.id,
    login: row.login,
    email: row.email || '',
    displayName: row.display_name || row.login,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationNameKk: row.organization_name_kk || '',
    regionId: row.region_id,
    regionName: row.region_name,
    regionNameKk: row.region_name_kk || '',
    createdAt: row.created_at,
  }))
}

export async function approveOrgAdminRequest(actor, id) {
  assertRole(actor, 'regional', 'super')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : null
  const pending = await usersRepo.findPendingOrgRequest(id, scopedRegionId)
  if (!pending) fail('Заявка не найдена', 404)
  const changes = await usersRepo.approveOrgRequest(id)
  if (!changes) fail('Заявка не найдена', 404)
  invalidateUserCache(id)
  invalidateStatsCache()
  return profile(id)
}

export async function rejectOrgAdminRequest(actor, id) {
  assertRole(actor, 'regional', 'super')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : null
  const pending = await usersRepo.findPendingOrgRequest(id, scopedRegionId)
  if (!pending) fail('Заявка не найдена', 404)
  const changes = await usersRepo.deletePendingOrgRequest(id)
  if (!changes) fail('Заявка не найдена', 404)
  invalidateUserCache(id)
}
