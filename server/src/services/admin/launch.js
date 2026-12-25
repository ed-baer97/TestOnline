import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { classCaption } from '../../domain/structure.js'
import * as classesRepo from '../../repositories/classes.js'
import * as employeeGroupsRepo from '../../repositories/employeeGroups.js'
import * as orgsRepo from '../../repositories/organizations.js'
import { getLaunchQuizForRegion, getQuizForActor, listLaunchQuizzesForRegion } from '../quizzes.js'
import { mustOrg, mustRegion } from './scope.js'

export async function launchTargets(actor) {
  let orgRows
  if (actor?.role === 'regional') {
    orgRows = await orgsRepo.listRegionOrganizationNames(actor.regionId)
  } else if (actor?.role === 'org') {
    const row = await orgsRepo.findOrganizationName(actor.organizationId)
    orgRows = row ? [row] : []
  } else if (actor?.role === 'host') {
    orgRows = actor.regionId ? await orgsRepo.listRegionOrganizationNames(actor.regionId) : []
  } else {
    fail('Недостаточно прав', 403)
  }
  if (!orgRows.length) return []
  const classes = await classesRepo.listClassesForLaunch(orgRows.map((org) => org.id))
  return orgRows
    .map((org) => ({
      id: org.id,
      name: org.name,
      nameKk: org.name_kk || '',
      classes: classes
        .filter((item) => item.organization_id === org.id)
        .map((item) => ({ id: item.id, label: classCaption(item), band: item.band }))
        .sort((a, b) => String(a.label).localeCompare(String(b.label), 'ru')),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

export async function listLaunchQuizzes(actor) {
  assertRole(actor, 'regional', 'org')
  if (actor.role === 'regional') return listLaunchQuizzesForRegion(actor.regionId)
  const org = await mustOrg(actor.organizationId)
  return listLaunchQuizzesForRegion(org.regionId)
}

export async function quizForRoom(actor, quizId, mode) {
  const priv = mode === 'private'
  if (actor?.role === 'host') {
    const quiz = await getQuizForActor(quizId, actor)
    if (!quiz) fail('Квиз не найден', 404)
    return quiz
  }
  if (actor?.role === 'regional') {
    if (!priv) fail('Выберите класс')
    const quiz = await getLaunchQuizForRegion(quizId, actor.regionId, null)
    if (!quiz) fail('Квиз не найден', 404)
    return quiz
  }
  if (actor?.role === 'org') {
    if (!priv) fail('Выберите класс')
    const org = await mustOrg(actor.organizationId)
    const quiz = await getLaunchQuizForRegion(quizId, org.regionId, 'education')
    if (!quiz) fail('Квиз не найден', 404)
    return quiz
  }
  fail('Недостаточно прав', 403)
}

export async function privateAudience(actor, organizationOrInput, classIdArg, quiz = null) {
  const input = organizationOrInput && typeof organizationOrInput === 'object'
    ? organizationOrInput
    : { organizationId: organizationOrInput, classId: classIdArg }
  const isEmployees = quiz?.audience === 'employees' || input?.scope === 'employees'
  if (isEmployees) {
    assertRole(actor, 'regional')
    if (quiz && quiz.audience !== 'employees') fail('Этот квиз не предназначен для сотрудников')
    if (input?.organizationId || input?.classId) fail('Квиз для сотрудников можно запускать только для сотрудников')
    const region = await mustRegion(actor.regionId)
    const rawGroupId = typeof input?.employeeGroupId === 'string' ? input.employeeGroupId.trim() : ''
    let group = null
    if (rawGroupId) {
      group = await employeeGroupsRepo.findGroup(rawGroupId, actor.regionId)
      if (!group) fail('Отдел не найден', 404)
    }
    const label = group?.name || 'Все сотрудники'
    return {
      kind: 'private',
      scope: 'employees',
      regionId: region.id,
      regionName: region.name,
      regionNameKk: region.nameKk || '',
      employeeGroupId: group?.id || null,
      groupLabel: label,
      organizationId: null,
      classId: null,
      band: null,
      organizationName: region.name,
      organizationNameKk: region.nameKk || '',
      classLabel: label,
    }
  }
  const targets = await launchTargets(actor)
  const org = targets.find((item) => item.id === input?.organizationId)
  if (!org) fail('Выберите организацию')
  const klass = org.classes.find((item) => item.id === input?.classId)
  if (!klass) fail('Выберите класс')
  return {
    kind: 'private',
    organizationId: org.id,
    classId: klass.id,
    band: klass.band,
    organizationName: org.name,
    organizationNameKk: org.nameKk || '',
    classLabel: klass.label,
  }
}
