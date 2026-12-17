import crypto from 'node:crypto'
import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { cleanLabel, optionalLabel, sameText } from '../../domain/text.js'
import * as districtsRepo from '../../repositories/districts.js'
import { invalidateRegisterOptionsCache } from '../accounts.js'
import { mustRegion } from './scope.js'

function regionIdFor(actor) {
  assertRole(actor, 'regional')
  return actor.regionId
}

export async function districtForOrganization(regionId, districtId) {
  const districts = await districtsRepo.countDistricts(regionId)
  if (!districts) return null
  const row = await districtsRepo.findDistrictInRegion(districtId, regionId)
  if (!row) fail('Выберите район')
  return row.id
}

export async function listDistricts(actor) {
  const id = regionIdFor(actor)
  const rows = await districtsRepo.listDistrictRows(id)
  return rows.map((row) => ({ id: row.id, name: row.name, nameKk: row.name_kk || '' }))
}

export async function createDistrict(actor, input) {
  const regionId = regionIdFor(actor)
  await mustRegion(regionId)
  const name = cleanLabel(input?.name, 2, 80, 'Название района')
  const nameKk = optionalLabel(input?.nameKk, 80, 'Название района')
  const rows = await districtsRepo.listDistrictNames(regionId)
  if (rows.some((row) => sameText(row.name, name) || (nameKk && row.name_kk && sameText(row.name_kk, nameKk)))) {
    fail('Такой район уже есть', 409)
  }
  const id = crypto.randomUUID()
  await districtsRepo.insertDistrict({
    id,
    regionId,
    name,
    nameKk,
    sortOrder: await districtsRepo.nextDistrictOrder(regionId),
    createdAt: new Date().toISOString(),
  })
  invalidateRegisterOptionsCache()
  return { id, name, nameKk }
}

export async function deleteDistrict(actor, id) {
  assertRole(actor, 'regional')
  const row = await districtsRepo.findDistrict(id)
  if (!row || row.region_id !== actor.regionId) fail('Район не найден', 404)
  const schools = await districtsRepo.countSchoolsInDistrict(id)
  if (schools) fail('Сначала удалите школы этого района')
  await districtsRepo.deleteDistrict(id)
  invalidateRegisterOptionsCache()
}
