import { assertRole } from '../../domain/access.js'
import { readPassword } from '../../domain/accounts.js'
import { fail } from '../../domain/errors.js'
import { cleanLabel } from '../../domain/text.js'
import * as quizzesRepo from '../../repositories/quizzes.js'
import * as usersRepo from '../../repositories/users.js'
import { changePassword, createAccount, invalidateUserCache, profile } from '../accounts.js'
import { mustRegion } from './scope.js'

export async function listHosts(actor, regionId = null) {
  assertRole(actor, 'super', 'regional')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : (regionId || null)
  if (scopedRegionId) await mustRegion(scopedRegionId)
  const rows = await usersRepo.listHosts(scopedRegionId)
  return rows
    .map((row) => ({
      id: row.id,
      login: row.login,
      displayName: row.display_name || row.login,
      regionId: row.region_id || null,
      regionName: row.region_name || '',
      regionNameKk: row.region_name_kk || '',
    }))
    .sort((a, b) => a.regionName.localeCompare(b.regionName, 'ru') || a.displayName.localeCompare(b.displayName, 'ru'))
}

export async function createHostAccount(actor, input) {
  assertRole(actor, 'super', 'regional')
  const regionId = actor.role === 'regional' ? actor.regionId : input?.regionId
  const region = await mustRegion(regionId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  return createAccount({
    role: 'host',
    login: input?.login,
    password: input?.password,
    displayName,
    regionId: region.id,
  })
}

export async function updateHostAccount(actor, id, input) {
  assertRole(actor, 'super', 'regional')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : null
  const current = await usersRepo.findHost(id, scopedRegionId)
  if (!current) fail('Ведущий не найден', 404)
  const targetRegionId = actor.role === 'regional' ? actor.regionId : (input?.regionId ?? current.region_id)
  const region = await mustRegion(targetRegionId)
  const displayName = cleanLabel(input?.displayName, 2, 80, 'Имя')
  const password = readPassword(input?.password)
  await usersRepo.updateHost(id, { displayName, regionId: region.id })
  await changePassword(id, password)
  invalidateUserCache(id)
  return profile(id)
}

export async function deleteHostAccount(actor, id) {
  assertRole(actor, 'super', 'regional')
  const scopedRegionId = actor.role === 'regional' ? actor.regionId : null
  const changes = await usersRepo.deleteHost(id, scopedRegionId)
  if (!changes) fail('Ведущий не найден', 404)
  await quizzesRepo.deleteHostQuizzes(id)
  invalidateUserCache(id)
}
