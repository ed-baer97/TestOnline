import crypto from 'node:crypto'
import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { GROUP_KEYS, bandFromRow, readAudience, readBand } from '../../domain/structure.js'
import { optionalLabel, sameText } from '../../domain/text.js'
import * as lessonsRepo from '../../repositories/lessons.js'
import * as repo from '../../repositories/lessonSections.js'
import { assertCanEditLesson, assertCanEditSection, canEditSection, mustLesson } from './access.js'

function mapSection(row) {
  const audience = readAudience(row.audience)
  return {
    id: row.id,
    name: row.name || '',
    nameKk: row.name_kk || '',
    band: row.band || null,
    regionId: row.region_id || null,
    regionName: row.region_name || '',
    regionNameKk: row.region_name_kk || '',
    ...(audience === 'employees' ? { audience: 'employees' } : {}),
    sortOrder: row.sort_order,
  }
}

function brief(row) {
  if (!row) return null
  const audience = readAudience(row.audience)
  return {
    id: row.section_id,
    name: row.name || '',
    nameKk: row.name_kk || '',
    band: row.band || null,
    regionId: row.region_id || null,
    ...(audience === 'employees' ? { audience: 'employees' } : {}),
    sortOrder: row.sort_order,
  }
}

function hasSameSectionName(row, name, nameKk) {
  return (name && row.name && sameText(row.name, name))
    || (nameKk && row.name_kk && sameText(row.name_kk, nameKk))
}

async function uniqueName(name, nameKk, exceptId = '', regionId = null, band = null, audience = 'education') {
  const rows = regionId ? await repo.listSections(regionId, band, audience) : await repo.listGlobalSections(band, audience)
  if (rows.some((row) => row.id !== exceptId && hasSameSectionName(row, name, nameKk))) {
    fail('Раздел с таким названием уже есть')
  }
}

export function assertSectionCompatible(section, lessonRegionId = null, expectedBand = null, expectedAudience = 'education') {
  const secAudience = readAudience(section.audience)
  const targetAudience = readAudience(expectedAudience)
  if (secAudience !== targetAudience) {
    fail('Раздел относится к другому контуру обучения')
  }
  if (!lessonRegionId) {
    if (section.regionId) fail('Общий урок можно поместить только в общий раздел')
  } else if (section.regionId && section.regionId !== lessonRegionId) {
    fail('Раздел не найден', 404)
  }
  if (targetAudience !== 'employees' && expectedBand && section.band && section.band !== expectedBand) {
    fail('Раздел относится к другой возрастной группе')
  }
}

export async function requireSection(id) {
  const row = await repo.findSection(id)
  if (!row) fail('Раздел не найден', 404)
  return mapSection(row)
}

export async function sectionBrief(lessonId) {
  return brief(await repo.findPlacement(lessonId))
}

export async function sectionBriefs() {
  const map = new Map()
  for (const row of await repo.listPlacements()) map.set(row.lesson_id, brief(row))
  return map
}

export async function placeLesson(lessonId, sectionId) {
  await requireSection(sectionId)
  const current = await repo.findPlacement(lessonId)
  if (current && current.section_id === sectionId) return
  await repo.replacePlacement(lessonId, sectionId)
  await lessonsRepo.setLessonSortOrder(lessonId, await lessonsRepo.nextLessonSortOrder())
}

export async function detachLesson(lessonId) {
  await repo.deleteLessonPlacement(lessonId)
}

export async function listLessonSections(actor, band = null, audienceInput = 'education') {
  assertRole(actor, 'super', 'regional')
  const audience = readAudience(audienceInput)
  const chosenBand = audience === 'employees' ? null : (band ? readBand(band) : null)
  const rows = await repo.listSections(actor.role === 'regional' ? actor.regionId : null, chosenBand, audience)
  return rows.map((row) => {
    const section = mapSection(row)
    return { ...section, editable: canEditSection(actor, section) }
  })
}

export async function createLessonSection(actor, input) {
  assertRole(actor, 'super', 'regional')
  const audience = readAudience(input?.audience)
  const band = audience === 'employees' ? null : readBand(input?.band)
  const name = optionalLabel(input?.name, 80, 'Название раздела')
  const nameKk = optionalLabel(input?.nameKk, 80, 'Название раздела')
  if (!name && !nameKk) fail('Название раздела: от 2 до 80 символов')
  const regionId = actor.role === 'regional' ? actor.regionId : null
  await uniqueName(name, nameKk, '', regionId, band, audience)
  const id = crypto.randomUUID()
  await repo.insertSection({
    id,
    name,
    nameKk,
    band,
    regionId,
    audience,
    sortOrder: await repo.nextSort(band, audience),
    createdAt: new Date().toISOString(),
  })
  const created = await requireSection(id)
  return { ...created, editable: true }
}

export async function updateLessonSection(actor, id, input) {
  assertRole(actor, 'super', 'regional')
  const current = await requireSection(id)
  assertCanEditSection(actor, current)
  const audience = readAudience(current.audience)
  const name = input?.name === undefined ? current.name : optionalLabel(input.name, 80, 'Название раздела')
  const nameKk = input?.nameKk === undefined ? current.nameKk : optionalLabel(input.nameKk, 80, 'Название раздела')
  if (!name && !nameKk) fail('Название раздела: от 2 до 80 символов')
  const nextBand = audience === 'employees'
    ? null
    : (input?.band === undefined ? current.band : readBand(input.band))
  if (audience !== 'employees' && nextBand !== current.band && (await repo.countSectionLessons(id)) > 0) {
    fail('Нельзя сменить возрастную группу у раздела с уроками')
  }
  await uniqueName(name, nameKk, id, current.regionId, nextBand, audience)
  await repo.updateSection(id, { name, nameKk, band: nextBand })
  const updated = await requireSection(id)
  return { ...updated, editable: true }
}

export async function deleteLessonSection(actor, id) {
  assertRole(actor, 'super', 'regional')
  const current = await requireSection(id)
  assertCanEditSection(actor, current)
  await repo.deleteSection(id)
}

export async function assignLessonSection(actor, lessonId, sectionId) {
  assertRole(actor, 'super', 'regional')
  const lesson = await mustLesson(lessonId)
  assertCanEditLesson(actor, lesson)
  const audience = readAudience(lesson.audience)
  const section = await requireSection(sectionId)
  assertSectionCompatible(section, lesson.region_id || null, audience === 'employees' ? null : bandFromRow(lesson), audience)
  await placeLesson(lessonId, sectionId)
  return { ...section, editable: canEditSection(actor, section) }
}

export async function reorderLessonSection(actor, sectionId, input = {}) {
  assertRole(actor, 'super', 'regional')
  const section = await requireSection(sectionId)
  assertCanEditSection(actor, section)
  const audience = readAudience(section.audience)
  if (audience !== 'employees' && !section.band) return { ok: true }
  const rows = await repo.listSectionsInBucket(section.band, actor.role === 'regional' ? actor.regionId : null, audience)
  const ids = rows.map((row) => row.id)
  const from = ids.indexOf(sectionId)
  if (from < 0) return { ok: true }
  const to = typeof input?.neighborId === 'string' && input.neighborId
    ? ids.indexOf(input.neighborId)
    : from + (Number(input?.direction) < 0 ? -1 : 1)
  if (to >= 0 && to < ids.length && to !== from) {
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    await repo.saveSectionOrder(ids)
  }
  return { ok: true }
}

export async function reorderLesson(actor, lessonId, input = {}) {
  assertRole(actor, 'super', 'regional')
  const lesson = await mustLesson(lessonId)
  assertCanEditLesson(actor, lesson)
  const audience = readAudience(lesson.audience)
  const placement = await repo.findPlacement(lessonId)
  const sectionId = placement?.section_id || null
  const rows = await lessonsRepo.listLessonsInBucket(sectionId, actor.role === 'regional' ? actor.regionId : null, audience)
  const ids = rows.map((row) => row.id)
  const from = ids.indexOf(lessonId)
  if (from < 0) return { ok: true }
  const to = typeof input?.neighborId === 'string' && input.neighborId
    ? ids.indexOf(input.neighborId)
    : from + (Number(input?.direction) < 0 ? -1 : 1)
  if (to >= 0 && to < ids.length && to !== from) {
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    await lessonsRepo.saveLessonOrder(ids, sectionId)
  }
  return { ok: true }
}

// Старые разделы без band автоматически закрепляются или расщепляются по возрастным группам их уроков.
export async function migrateSectionsToBands() {
  const sections = await repo.listUnbandedSections()
  for (const section of sections) {
    const lessons = await repo.listSectionLessonGroups(section.id)
    const byBand = new Map()
    for (const lesson of lessons) {
      const band = bandFromRow(lesson)
      if (!band) continue
      if (!byBand.has(band)) byBand.set(band, [])
      byBand.get(band).push(lesson.id)
    }
    const foundBands = GROUP_KEYS.filter((key) => byBand.has(key))
    if (foundBands.length === 0) {
      await repo.setSectionBand(section.id, bandFromRow(section) || 'grades_5_9')
      continue
    }
    const [firstBand, ...otherBands] = foundBands
    await repo.setSectionBand(section.id, firstBand)
    const regionId = section.region_id || null
    for (const band of otherBands) {
      const existingRows = regionId ? await repo.listSections(regionId, band) : await repo.listGlobalSections(band)
      const matched = existingRows.find(
        (row) => (row.region_id || null) === regionId && hasSameSectionName(row, section.name, section.name_kk),
      )
      let targetId = matched?.id || ''
      if (!targetId) {
        targetId = crypto.randomUUID()
        await repo.insertSection({
          id: targetId,
          name: section.name,
          nameKk: section.name_kk || '',
          band,
          regionId,
          sortOrder: section.sort_order ?? await repo.nextSort(band),
          createdAt: section.created_at || new Date().toISOString(),
        })
      }
      await repo.reassignLessonsToSection(byBand.get(band), targetId)
    }
  }
  return sections.length
}
