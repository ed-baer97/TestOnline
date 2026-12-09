import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { BANDS } from '../../domain/structure.js'
import { createTtlCache } from '../../infrastructure/lruCache.js'
import * as statsRepo from '../../repositories/platformStats.js'
import { mustLesson } from '../lessons/access.js'
import { mustOrg, mustRegion, orgInRegion } from './scope.js'
import { buildLessonBands, buildQuizBands, notePrivateQuiz, notePublicQuiz } from './statsBands.js'
import {
  groupLabels,
  mistakeBucket,
  parseQuizQuestions,
  questionMap,
  rateFrom,
  tallyQuiz,
} from './statsHelpers.js'

export { orgStats } from './orgStats.js'

const statsCache = createTtlCache({ max: 200, ttlMs: 10_000 })

export function invalidateStatsCache() {
  statsCache.clear()
}

async function regionCatalog() {
  const cached = statsCache.get('platform')
  if (cached) return cached

  const [regions, districtCounts, orgCounts, catalogRows] = await Promise.all([
    statsRepo.listRegionStatsBase(),
    statsRepo.countDistrictsByRegion(),
    statsRepo.countOrganizationsByRegion(),
    statsRepo.aggregateRegionCatalogStats(),
  ])

  const byRegion = new Map(catalogRows.map((row) => [row.region_id, row]))
  const totals = {
    regions: regions.length,
    organizations: 0,
    learners: 0,
    activeLearners: 0,
    attempts: 0,
    correct: 0,
    answered: 0,
  }
  for (const value of orgCounts.values()) totals.organizations += value
  for (const row of catalogRows) {
    totals.learners += Number(row.learners || 0)
    totals.activeLearners += Number(row.active_learners || 0)
    totals.attempts += Number(row.attempts || 0)
    totals.correct += Number(row.correct || 0)
    totals.answered += Number(row.answered || 0)
  }
  totals.rate = rateFrom(totals.correct, totals.answered)

  const result = {
    scope: 'platform',
    totals,
    regions: regions
      .map((row) => {
        const stat = byRegion.get(row.id)
        const correct = Number(stat?.correct || 0)
        const answered = Number(stat?.answered || 0)
        return {
          id: row.id,
          name: row.name,
          nameKk: row.name_kk || '',
          districts: districtCounts.get(row.id) || 0,
          organizations: orgCounts.get(row.id) || 0,
          learners: Number(stat?.learners || 0),
          activeLearners: Number(stat?.active_learners || 0),
          attempts: Number(stat?.attempts || 0),
          correct,
          answered,
          rate: rateFrom(correct, answered),
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  }
  statsCache.set('platform', result)
  return result
}

export async function platformStats(actor, requestedRegionId = null) {
  assertRole(actor, 'super', 'regional')
  if (actor.role !== 'regional' && !requestedRegionId) return regionCatalog()
  const regionId = actor.role === 'regional' ? actor.regionId : requestedRegionId
  if (!regionId) fail('Недостаточно прав', 403)

  const cacheKey = `region:${regionId}`
  const cached = statsCache.get(cacheKey)
  if (cached) return cached

  const region = await mustRegion(regionId)
  const [
    districtRows,
    orgRows,
    lessonRows,
    roster,
    lessonOrgRows,
    districtScoreRows,
    activeLearnerCount,
    orgActiveRows,
    choiceRows,
    quizRows,
    resultRows,
  ] = await Promise.all([
    statsRepo.listRegionDistricts(regionId),
    statsRepo.listRegionOrganizations(regionId),
    statsRepo.listAllLessons(),
    statsRepo.listRegionLearners(regionId),
    statsRepo.aggregateRegionLessonOrgStats(regionId),
    statsRepo.aggregateRegionDistrictLessonScores(regionId),
    statsRepo.countRegionActiveLearners(regionId),
    statsRepo.aggregateRegionOrgActiveLearners(regionId),
    statsRepo.aggregateRegionLessonAnswerChoices(regionId),
    statsRepo.listPlatformQuizzes(),
    statsRepo.listRegionQuizResults(regionId),
  ])

  const peopleById = new Map(roster.map((row) => [row.id, { name: row.display_name, orgId: row.organization_id, band: row.band || '' }]))
  const learnersByName = new Map()
  for (const row of roster) {
    const key = `${row.organization_id}\n${String(row.display_name || '').trim().toLowerCase()}`
    const list = learnersByName.get(key) || []
    if (row.band) list.push(row.band)
    learnersByName.set(key, list)
  }

  const resultsByQuiz = new Map()
  for (const row of resultRows) {
    const key = row.quiz_id || row.quiz_title
    const list = resultsByQuiz.get(key) || []
    list.push(row)
    resultsByQuiz.set(key, list)
  }

  const districtScores = new Map(
    districtScoreRows.map((row) => [row.district_id, { correct: Number(row.correct || 0), answered: Number(row.answered || 0) }]),
  )
  const districts = districtRows.map((row) => {
    const score = districtScores.get(row.id) || { correct: 0, answered: 0 }
    return {
      id: row.id,
      name: row.name,
      nameKk: row.name_kk || '',
      region: row.region_name,
      regionKk: row.region_name_kk || '',
      organizations: Number(row.organizations),
      learners: Number(row.learners),
      correct: score.correct,
      answered: score.answered,
      rate: rateFrom(score.correct, score.answered),
    }
  })

  const organizations = orgRows.map((row) => ({
    id: row.id,
    name: row.name,
    nameKk: row.name_kk || '',
    districtId: row.district_id || '',
    district: row.district_name || '',
    districtKk: row.district_name_kk || '',
    region: row.region_name,
    regionKk: row.region_name_kk || '',
    classes: Number(row.classes),
    learners: Number(row.learners),
  }))

  const lessonOrg = new Map()
  const lessonTotalsMap = new Map()
  const orgAttempts = new Map()
  const orgLessonScores = new Map()
  const activeOrgs = new Set()

  for (const row of lessonOrgRows) {
    const stat = {
      attempts: Number(row.attempts || 0),
      learners: Number(row.learners || 0),
      correct: Number(row.correct || 0),
      answered: Number(row.answered || 0),
    }
    let byOrg = lessonOrg.get(row.lesson_id)
    if (!byOrg) {
      byOrg = new Map()
      lessonOrg.set(row.lesson_id, byOrg)
    }
    byOrg.set(row.organization_id, stat)

    const lt = lessonTotalsMap.get(row.lesson_id) || { attempts: 0, learners: 0, correct: 0, answered: 0 }
    lt.attempts += stat.attempts
    lt.learners += stat.learners
    lt.correct += stat.correct
    lt.answered += stat.answered
    lessonTotalsMap.set(row.lesson_id, lt)

    if (row.organization_id) {
      activeOrgs.add(row.organization_id)
      orgAttempts.set(row.organization_id, (orgAttempts.get(row.organization_id) || 0) + stat.attempts)
      const os = orgLessonScores.get(row.organization_id) || { correct: 0, answered: 0 }
      os.correct += stat.correct
      os.answered += stat.answered
      orgLessonScores.set(row.organization_id, os)
    }
  }

  const lessonPacks = new Map()
  const mistakes = new Map()
  const totals = { attempts: 0, correct: 0, answered: 0, quizRuns: 0, quizParticipants: 0, quizCorrect: 0, quizAnswered: 0 }

  const lessons = lessonRows.map((row) => {
    const ru = questionMap(row.questions)
    const kk = questionMap(row.questions_kk)
    lessonPacks.set(row.id, { row, ru, kk })
    const lt = lessonTotalsMap.get(row.id) || { attempts: 0, learners: 0, correct: 0, answered: 0 }
    totals.attempts += lt.attempts
    totals.correct += lt.correct
    totals.answered += lt.answered
    return {
      id: row.id,
      title: row.title,
      titleKk: row.title_kk || '',
      format: row.format === 'video' ? 'Видео' : 'Презентация',
      groups: groupLabels(row),
      bands: BANDS.filter((band) => row[band.id]).map((band) => band.id),
      attempts: lt.attempts,
      learners: lt.learners,
      correct: lt.correct,
      answered: lt.answered,
      rate: rateFrom(lt.correct, lt.answered),
    }
  })

  for (const choice of choiceRows) {
    const packEntry = lessonPacks.get(choice.lesson_id)
    if (!packEntry) continue
    const { row, ru, kk } = packEntry
    const pack = choice.lang === 'kk' && kk.size ? kk : ru
    const question = pack.get(choice.question_id)
    if (!question) continue
    const right = Number(choice.chosen) === question.correctIndex
    const count = Number(choice.cnt || 0)
    const bucket = mistakeBucket(mistakes, `lesson:${row.id}:${question.id}`, {
      text: ru.get(question.id)?.text || question.text || '',
      textKk: kk.get(question.id)?.text || '',
      source: row.title,
      sourceKk: row.title_kk || '',
      kind: 'Урок',
    })
    if (right) bucket.correct += count
    else bucket.wrong += count
  }

  const publicQuizzes = []
  const orgScores = new Map()
  for (const [orgId, score] of orgLessonScores) orgScores.set(orgId, { ...score })
  const quizPrivate = new Map()
  const quizPublic = new Map()
  const knownQuizIds = new Set(quizRows.map((row) => row.id))
  const allQuizRows = [...quizRows]
  for (const [quizId, runs] of resultsByQuiz) {
    if (knownQuizIds.has(quizId)) continue
    const sample = runs[0]
    allQuizRows.push({
      id: quizId,
      title: sample?.quiz_title || 'Удалённый квиз',
      questions: '[]',
      deleted: true,
    })
  }
  for (const row of allQuizRows) {
    const parsedQuestions = parseQuizQuestions(row.questions)
    const runs = resultsByQuiz.get(row.id) || []
    const publicRuns = runs.filter((item) => item.access !== 'private')
    const privateRuns = runs.filter((item) => item.access === 'private')
    if (!row.deleted) {
      publicQuizzes.push(tallyQuiz(row, parsedQuestions, publicRuns, 'public', mistakes, orgScores))
      notePublicQuiz(parsedQuestions.byId, row, publicRuns, quizPublic)
    }
    const privateTally = tallyQuiz(row, parsedQuestions, privateRuns, 'private', mistakes, orgScores)
    totals.quizRuns += privateTally.runs
    totals.quizParticipants += privateTally.participants
    totals.quizCorrect += privateTally.correct
    totals.quizAnswered += privateTally.answered
    for (const result of privateRuns) if (result.organization_id) activeOrgs.add(result.organization_id)
    for (const result of privateRuns) notePrivateQuiz(parsedQuestions.byId, row, result, quizPrivate, peopleById, learnersByName)
  }

  const orgActiveLearners = new Map(
    orgActiveRows.map((row) => [row.organization_id, Number(row.active_learners || 0)]),
  )

  for (const org of organizations) {
    const score = orgScores.get(org.id) || { correct: 0, answered: 0 }
    org.correct = score.correct
    org.answered = score.answered
    org.rate = rateFrom(score.correct, score.answered)
    org.attempts = orgAttempts.get(org.id) || 0
    org.activeLearners = orgActiveLearners.get(org.id) || 0
    org.active = activeOrgs.has(org.id)
  }
  activeOrgs.delete(undefined)

  const lessonBands = buildLessonBands(lessonRows, districts, organizations, lessonOrg)
  const quizBands = buildQuizBands(allQuizRows, districts, organizations, quizPrivate, quizPublic)
  const learnerTotal = organizations.reduce((sum, org) => sum + org.learners, 0)

  const result = {
    scope: 'region',
    regionId,
    title: region.name,
    titleKk: region.nameKk,
    cards: [
      { label: 'Районов', value: districts.length },
      { label: 'Организаций', value: organizations.length },
      { label: 'Уроков', value: lessons.length },
      { label: 'Квизов', value: quizRows.length },
    ],
    totals: {
      ...totals,
      learners: learnerTotal,
      activeLearners: activeLearnerCount,
      activeOrganizations: activeOrgs.size,
      rate: rateFrom(totals.correct, totals.answered),
      quizRate: rateFrom(totals.quizCorrect, totals.quizAnswered),
    },
    districts,
    organizations,
    lessons,
    lessonBands,
    quizBands,
    publicQuizzes,
    mistakes: [...mistakes.values()]
      .filter((item) => item.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong || b.correct - a.correct || a.text.localeCompare(b.text, 'ru')),
  }
  statsCache.set(cacheKey, result)
  return result
}

export async function lessonOrgPeople(actor, lessonId, organizationId) {
  assertRole(actor, 'super', 'regional')
  if (!lessonId || !organizationId) fail('Укажите урок и организацию')
  await mustLesson(lessonId)
  if (actor.role === 'regional') await orgInRegion(organizationId, actor.regionId)
  else await mustOrg(organizationId)
  const rows = await statsRepo.listLessonOrgPeople(lessonId, organizationId)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    attempts: Number(row.attempts || 0),
    correct: Number(row.correct || 0),
    answered: Number(row.answered || 0),
  }))
}
