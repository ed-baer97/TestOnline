import { fail } from '../../domain/errors.js'
import { GROUP_KEYS } from '../../domain/structure.js'
import { config } from '../../infrastructure/config.js'
import * as classesRepo from '../../repositories/classes.js'
import * as lessonsRepo from '../../repositories/lessons.js'
import * as organizationsRepo from '../../repositories/organizations.js'

export function attemptLimit() {
  return config.lessonMaxAttempts
}

export async function learnerBand(actor) {
  if (actor.band && GROUP_KEYS.includes(actor.band)) return actor.band
  const row = await classesRepo.findClassBand(actor.classId)
  if (!row?.band || !GROUP_KEYS.includes(row.band)) fail('Класс тестируемого не найден', 404)
  return row.band
}

export async function orgDetails(actor) {
  if (!actor.organizationId) return { regionId: null, bands: [] }
  const org = await organizationsRepo.findOrganization(actor.organizationId)
  if (!org) fail('Организация не найдена', 404)
  return {
    regionId: org.regionId || null,
    bands: GROUP_KEYS.filter((key) => org.groups[key]),
  }
}

export async function orgBands(actor) {
  return (await orgDetails(actor)).bands
}

export async function canSee(actor, row) {
  const audience = row.audience === 'employees' ? 'employees' : 'education'
  if (actor.role === 'employee') {
    if (audience !== 'employees') return false
    return !row.region_id || row.region_id === actor.regionId
  }
  if (audience === 'employees') {
    if (actor.role === 'super') return true
    if (actor.role === 'regional') return row.region_id == null || row.region_id === actor.regionId
    return false
  }
  if (actor.role === 'super') return true
  if (actor.role === 'regional') return row.region_id == null || row.region_id === actor.regionId
  if (actor.role === 'org') {
    const org = await orgDetails(actor)
    if (row.region_id && row.region_id !== org.regionId) return false
    return org.bands.some((band) => Boolean(row[band]))
  }
  if (actor.role !== 'learner') return false
  const org = await orgDetails(actor)
  if (row.region_id && row.region_id !== org.regionId) return false
  const band = await learnerBand(actor)
  return Boolean(row[band])
}

export function canEditLesson(actor, row) {
  if (actor?.role === 'super') return true
  if (actor?.role === 'regional') return Boolean(row?.region_id && row.region_id === actor.regionId)
  return false
}

export function assertCanEditLesson(actor, row) {
  if (actor?.role === 'super') return
  if (actor?.role === 'regional') {
    if (!row?.region_id) fail('Недостаточно прав', 403)
    if (row.region_id !== actor.regionId) fail('Урок не найден', 404)
    return
  }
  fail('Недостаточно прав', 403)
}

export function canEditSection(actor, section) {
  if (actor?.role === 'super') return true
  const secRegionId = section?.regionId ?? section?.region_id ?? null
  if (actor?.role === 'regional') return Boolean(secRegionId && secRegionId === actor.regionId)
  return false
}

export function assertCanEditSection(actor, section) {
  if (actor?.role === 'super') return
  if (actor?.role === 'regional') {
    const secRegionId = section?.regionId ?? section?.region_id ?? null
    if (!secRegionId) fail('Недостаточно прав', 403)
    if (secRegionId !== actor.regionId) fail('Раздел не найден', 404)
    return
  }
  fail('Недостаточно прав', 403)
}

export async function mustLesson(id) {
  const row = await lessonsRepo.findLesson(id)
  if (!row) fail('Урок не найден', 404)
  return row
}
