import { db } from '../infrastructure/db/index.js'
import { count } from './sql.js'

const FIELDS = 's.id, s.name, s.name_kk, s.band, s.region_id, s.audience, s.sort_order, s.created_at, r.name AS region_name, r.name_kk AS region_name_kk'

export async function listSections(regionId = null, band = null, audience = 'education') {
  const where = ["COALESCE(s.audience, 'education') = ?"]
  const params = [audience === 'employees' ? 'employees' : 'education']
  if (regionId) {
    where.push('(s.region_id IS NULL OR s.region_id = ?)')
    params.push(regionId)
  }
  if (band && audience !== 'employees') {
    where.push('s.band = ?')
    params.push(band)
  }
  const clause = `WHERE ${where.join(' AND ')}`
  return db.all(
    `SELECT ${FIELDS}
       FROM lesson_sections s
       LEFT JOIN regions r ON r.id = s.region_id
      ${clause}
      ORDER BY s.sort_order ASC, s.name ASC, s.id ASC`,
    ...params,
  )
}

export async function listGlobalSections(band = null, audience = 'education') {
  const where = ['s.region_id IS NULL', "COALESCE(s.audience, 'education') = ?"]
  const params = [audience === 'employees' ? 'employees' : 'education']
  if (band && audience !== 'employees') {
    where.push('s.band = ?')
    params.push(band)
  }
  return db.all(
    `SELECT ${FIELDS}
       FROM lesson_sections s
       LEFT JOIN regions r ON r.id = s.region_id
      WHERE ${where.join(' AND ')}
      ORDER BY s.sort_order ASC, s.name ASC, s.id ASC`,
    ...params,
  )
}

export async function countSectionsInRegion(regionId) {
  return count('SELECT COUNT(*) AS n FROM lesson_sections WHERE region_id = ?', regionId)
}

export async function countSectionLessons(sectionId) {
  return count('SELECT COUNT(*) AS n FROM lesson_section_lessons WHERE section_id = ?', sectionId)
}

export async function findSection(id) {
  return db.get(
    `SELECT ${FIELDS}
       FROM lesson_sections s
       LEFT JOIN regions r ON r.id = s.region_id
      WHERE s.id = ?`,
    id,
  )
}

export async function nextSort(band = null, audience = 'education') {
  const aud = audience === 'employees' ? 'employees' : 'education'
  const row = band && aud !== 'employees'
    ? await db.get("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM lesson_sections WHERE band = ? AND COALESCE(audience, 'education') = ?", band, aud)
    : await db.get("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM lesson_sections WHERE COALESCE(audience, 'education') = ?", aud)
  return Number(row?.n || 0)
}

export async function insertSection({ id, name, nameKk = '', band = null, regionId = null, audience = 'education', sortOrder, createdAt }) {
  await db.run(
    `INSERT INTO lesson_sections (
      id, name, name_kk, band, region_id, audience, sort_order, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    name,
    nameKk,
    band || null,
    regionId || null,
    audience === 'employees' ? 'employees' : 'education',
    sortOrder,
    createdAt,
  )
}

export async function updateSection(id, { name, nameKk = '', band }) {
  await db.run(
    `UPDATE lesson_sections
     SET name = ?, name_kk = ?, band = ?
     WHERE id = ?`,
    name,
    nameKk,
    band,
    id,
  )
}

export async function listSectionsInBucket(band, regionId = null, audience = 'education') {
  const aud = audience === 'employees' ? 'employees' : 'education'
  const where = ["COALESCE(audience, 'education') = ?"]
  const params = [aud]
  if (aud !== 'employees') {
    where.push('band = ?')
    params.push(band)
  }
  if (regionId) {
    where.push('region_id = ?')
    params.push(regionId)
  }
  return db.all(
    `SELECT id
       FROM lesson_sections
      WHERE ${where.join(' AND ')}
      ORDER BY sort_order ASC, name ASC, id ASC`,
    ...params,
  )
}

export async function saveSectionOrder(orderedIds) {
  await db.tx(async (tx) => {
    for (const [index, id] of orderedIds.entries()) {
      await tx.run('UPDATE lesson_sections SET sort_order = ? WHERE id = ?', index, id)
    }
  })
}

export async function listUnbandedSections() {
  return db.all(
    `SELECT id, name, name_kk, region_id, sort_order, grades_1_4, grades_5_9, grades_10_11, students, created_at
       FROM lesson_sections
      WHERE COALESCE(audience, 'education') = 'education'
        AND (band IS NULL OR band = '')
      ORDER BY sort_order ASC, created_at ASC, id ASC`,
  )
}

export async function listSectionLessonGroups(sectionId) {
  return db.all(
    `SELECT l.id, l.grades_1_4, l.grades_5_9, l.grades_10_11, l.students
       FROM lesson_section_lessons link
       JOIN lessons l ON l.id = link.lesson_id
      WHERE link.section_id = ?
      ORDER BY COALESCE(l.sort_order, link.sort_order, 0) ASC, l.created_at ASC, l.id ASC`,
    sectionId,
  )
}

export async function setSectionBand(id, band) {
  await db.run('UPDATE lesson_sections SET band = ? WHERE id = ?', band, id)
}

export async function reassignLessonsToSection(lessonIds, targetSectionId) {
  if (!lessonIds.length) return
  await db.tx(async (tx) => {
    const row = await tx.get(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM lesson_section_lessons WHERE section_id = ?',
      targetSectionId,
    )
    let order = Number(row?.n || 0)
    for (const lessonId of lessonIds) {
      await tx.run(
        'UPDATE lesson_section_lessons SET section_id = ?, sort_order = ? WHERE lesson_id = ?',
        targetSectionId,
        order,
        lessonId,
      )
      order += 1
    }
  })
}

export async function deleteSection(id) {
  await db.tx(async (tx) => {
    await tx.run('DELETE FROM lesson_section_lessons WHERE section_id = ?', id)
    await tx.run('DELETE FROM lesson_sections WHERE id = ?', id)
  })
}

export async function listPlacements() {
  return db.all(
    `SELECT link.lesson_id, link.section_id, section.name, section.name_kk, section.band, section.region_id, section.audience, section.sort_order
     FROM lesson_section_lessons link
     JOIN lesson_sections section ON section.id = link.section_id`,
  )
}

export async function findPlacement(lessonId) {
  return db.get(
    `SELECT link.lesson_id, link.section_id, section.name, section.name_kk, section.band, section.region_id, section.audience, section.sort_order
     FROM lesson_section_lessons link
     JOIN lesson_sections section ON section.id = link.section_id
     WHERE link.lesson_id = ?`,
    lessonId,
  )
}

export async function replacePlacement(lessonId, sectionId) {
  await db.tx(async (tx) => {
    await tx.run('DELETE FROM lesson_section_lessons WHERE lesson_id = ?', lessonId)
    const row = await tx.get(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM lesson_section_lessons WHERE section_id = ?',
      sectionId,
    )
    await tx.run(
      'INSERT INTO lesson_section_lessons (section_id, lesson_id, sort_order) VALUES (?, ?, ?)',
      sectionId,
      lessonId,
      Number(row?.n || 0),
    )
  })
}

export async function deleteLessonPlacement(lessonId) {
  await db.run('DELETE FROM lesson_section_lessons WHERE lesson_id = ?', lessonId)
}
