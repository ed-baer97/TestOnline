import { fail } from '../domain/errors.js'
import { bandForGrade } from '../domain/structure.js'
import { cleanLabel, cleanText } from '../domain/text.js'
import * as classesRepo from '../repositories/classes.js'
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
  if (!org.groups.grades_1_4 && !org.groups.grades_5_9 && !org.groups.grades_10_11) {
    fail('Эта организация предназначена только для студентов')
  }
  if (!org.groups[band.id]) await organizationsRepo.enableOrganizationGroup(org.id, band.id)

  return classesRepo.findOrCreateGradeClass({
    organizationId: org.id,
    band: band.id,
    grade,
    name,
  })
}

export async function ensureStudentGroup(organizationId, input = {}) {
  const org = await organizationsRepo.findOrganization(organizationId)
  if (!org) fail('Организация не найдена', 404)
  if (!org.groups.students) fail('Эта организация не принимает регистрацию студентов')
  const trackId = typeof input.trackId === 'string' ? input.trackId.trim() : ''
  const classId = typeof input.classId === 'string' ? input.classId.trim() : ''
  const trackName = (trackId || classId) ? '' : cleanLabel(input.trackName, 2, 40, 'Название курса')
  const groupName = classId ? '' : cleanLabel(input.groupName, 1, 20, 'Название группы')

  return classesRepo.findOrCreateStudentClass({
    organizationId: org.id,
    trackId: trackId || null,
    trackName,
    classId: classId || null,
    groupName,
  })
}
