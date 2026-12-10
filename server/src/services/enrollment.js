import crypto from 'node:crypto'
import { fail } from '../domain/errors.js'
import { bandForGrade } from '../domain/structure.js'
import { cleanText } from '../domain/text.js'
import { db } from '../infrastructure/db/index.js'
import * as organizationsRepo from '../repositories/organizations.js'

const LITER_RE = /^[a-zа-яёәғқңөұүһі]{1,3}$/u

export function normalizeLiter(value) {
  const text = cleanText(value).toLocaleLowerCase('ru').replace(/[\s-]+/g, '')
  if (!LITER_RE.test(text)) fail('Литер: от 1 до 3 букв')
  return text
}

export function compactClassName(name) {
  return String(name || '').toLocaleLowerCase('ru').replace(/[\s-]+/g, '')
}

// Класс «11а» ищется без учёта регистра и пробелов. Если в школе его ещё нет — создаётся.
export async function ensureGradeClass(organizationId, gradeInput, literInput) {
  const grade = Number(gradeInput)
  const band = Number.isInteger(grade) ? bandForGrade(grade) : null
  if (!band) fail('Выберите класс от 1 до 11')
  const liter = normalizeLiter(literInput)
  const name = `${grade}${liter}`
  const org = await organizationsRepo.findOrganization(organizationId)
  if (!org) fail('Организация не найдена', 404)
  if (!org.groups[band.id]) await organizationsRepo.enableOrganizationGroup(org.id, band.id)

  return db.tx(async (tx) => {
    await tx.run('SELECT pg_advisory_xact_lock(hashtext(?)::bigint)', `class:${org.id}:${band.id}:${grade}:${name}`)
    const rows = await tx.all(
      'SELECT id, name FROM classes WHERE organization_id = ? AND band = ? AND grade = ?',
      org.id,
      band.id,
      grade,
    )
    const found = rows.find((row) => compactClassName(row.name) === name)
    if (found) return { id: found.id, name: found.name, band: band.id, grade }
    const id = crypto.randomUUID()
    await tx.run(
      `INSERT INTO classes (id, organization_id, band, grade, track_id, name, created_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?)`,
      id,
      org.id,
      band.id,
      grade,
      name,
      new Date().toISOString(),
    )
    return { id, name, band: band.id, grade }
  })
}
