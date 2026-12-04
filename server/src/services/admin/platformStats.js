import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { BANDS } from '../../domain/structure.js'
import * as statsRepo from '../../repositories/platformStats.js'
import { mustRegion } from './scope.js'
import { buildLessonBands, buildQuizBands, notePrivateQuiz, notePublicQuiz } from './statsBands.js'
import {
  answeredOf,
  groupLabels,
  lessonScores,
  mistakeBucket,
  parseJson,
  parseQuizQuestions,
  questionMap,
  rateFrom,
  rateOf,
  tallyQuiz,
} from './statsHelpers.js'

export { orgStats } from './orgStats.js'

async function regionCatalog() {
  const [regions, districtCounts, orgCounts, learnerRows] = await Promise.all([
    statsRepo.listRegionStatsBase(),
    statsRepo.countDistrictsByRegion(),
    statsRepo.countOrganizationsByRegion(),
    statsRepo.listAllLearnerRegions(),
  ])
  const learnerCountsMap = new Map()
  for (const row of learnerRows) learnerCountsMap.set(row.region_id, (learnerCountsMap.get(row.region_id) || 0) + 1)
  const byUser = await lessonScores(learnerRows.map((row) => row.id))
  const scores = new Map()
  const totals = { regions: regions.length, organizations: 0, learners: learnerRows.length, activeLearners: 0, attempts: 0, correct: 0, answered: 0 }
  for (const value of orgCounts.values()) totals.organizations += value
  for (const row of learnerRows) {
    const score = byUser.get(row.id)
    if (!score) continue
    const current = scores.get(row.region_id) || { correct: 0, answered: 0, attempts: 0, active: 0 }
    current.correct += score.correct
    current.answered += score.answered
    current.attempts += score.attempts || 0
    current.active += 1
    scores.set(row.region_id, current)
    totals.activeLearners += 1
    totals.attempts += score.attempts || 0
    totals.correct += score.correct
    totals.answered += score.answered
  }
  totals.rate = rateFrom(totals.correct, totals.answered)
  return {
    scope: 'platform',
    totals,
    regions: regions
      .map((row) => ({
        id: row.id,
        name: row.name,
        nameKk: row.name_kk || '',
        districts: districtCounts.get(row.id) || 0,
        organizations: orgCounts.get(row.id) || 0,
        learners: learnerCountsMap.get(row.id) || 0,
        activeLearners: scores.get(row.id)?.active || 0,
        attempts: scores.get(row.id)?.attempts || 0,
        correct: scores.get(row.id)?.correct || 0,
        answered: answeredOf(scores, row.id),
        rate: rateOf(scores.get(row.id)),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
  }
}

export async function platformStats(actor, requestedRegionId = null) {
  assertRole(actor, 'super', 'regional')
  if (actor.role !== 'regional' && !requestedRegionId) return regionCatalog()
  const regionId = actor.role === 'regional' ? actor.regionId : requestedRegionId
  if (!regionId) fail('Недостаточно прав', 403)
  const region = await mustRegion(regionId)
  const [districtRows, orgRows, lessonRows, roster, attemptRows, quizRows, resultRows] = await Promise.all([
    statsRepo.listRegionDistricts(regionId),
    statsRepo.listRegionOrganizations(regionId),
    statsRepo.listAllLessons(),
    statsRepo.listRegionLearners(regionId),
    statsRepo.listRegionLessonAttempts(regionId),
    statsRepo.listPlatformQuizzes(),
    statsRepo.listRegionQuizResults(regionId),
  ])

  const regionUserIds = new Set(roster.map((row) => row.id))
  const peopleById = new Map(roster.map((row) => [row.id, { name: row.display_name, orgId: row.organization_id, band: row.band || '' }]))
  const learnersByName = new Map()
  const learnerDistrict = new Map()
  for (const row of roster) {
    if (row.district_id) learnerDistrict.set(row.id, row.district_id)
    const key = `${row.organization_id}\n${String(row.display_name || '').trim().toLowerCase()}`
    const list = learnersByName.get(key) || []
    if (row.band) list.push(row.band)
    learnersByName.set(key, list)
  }

  const attemptsByLesson = new Map()
  for (const row of attemptRows) {
    const list = attemptsByLesson.get(row.lesson_id) || []
    list.push(row)
    attemptsByLesson.set(row.lesson_id, list)
  }

  const resultsByQuiz = new Map()
  for (const row of resultRows) {
    const key = row.quiz_id || row.quiz_title
    const list = resultsByQuiz.get(key) || []
    list.push(row)
    resultsByQuiz.set(key, list)
  }

  const districts = districtRows.map((row) => ({
    id: row.id,
    name: row.name,
    nameKk: row.name_kk || '',
    region: row.region_name,
    regionKk: row.region_name_kk || '',
    organizations: Number(row.organizations),
    learners: Number(row.learners),
  }))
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
  const districtScores = new Map()
  const mistakes = new Map()
  const activeLearners = new Set()
  const activeOrgs = new Set()
  const totals = { attempts: 0, correct: 0, answered: 0, quizRuns: 0, quizParticipants: 0, quizCorrect: 0, quizAnswered: 0 }

  function lessonSlot(lessonId, userId) {
    const person = peopleById.get(userId)
    if (!person) return null
    let byOrg = lessonOrg.get(lessonId)
    if (!byOrg) {
      byOrg = new Map()
      lessonOrg.set(lessonId, byOrg)
    }
    let bucket = byOrg.get(person.orgId)
    if (!bucket) {
      bucket = { attempts: 0, users: new Map() }
      byOrg.set(person.orgId, bucket)
    }
    let user = bucket.users.get(userId)
    if (!user) {
      user = { id: userId, name: person.name, attempts: 0, correct: 0, answered: 0 }
      bucket.users.set(userId, user)
    }
    return { bucket, user }
  }

  const lessons = lessonRows.map((row) => {
    const ru = questionMap(row.questions)
    const kk = questionMap(row.questions_kk)
    const attempts = attemptsByLesson.get(row.id) || []
    const learners = new Set()
    let taken = 0
    let correct = 0
    let answeredTotal = 0
    for (const attempt of attempts) {
      if (!regionUserIds.has(attempt.user_id)) continue
      taken += 1
      learners.add(attempt.user_id)
      activeLearners.add(attempt.user_id)
      const slot = lessonSlot(row.id, attempt.user_id)
      if (slot) {
        slot.bucket.attempts += 1
        slot.user.attempts += 1
        activeOrgs.add(peopleById.get(attempt.user_id)?.orgId)
      }
      const pack = attempt.lang === 'kk' && kk.size ? kk : ru
      const given = parseJson(attempt.answers, [])
      if (!Array.isArray(given)) continue
      for (const answer of given) {
        const question = pack.get(answer?.questionId)
        if (!question) continue
        const chosen = Number(answer.chosen)
        const answered = Number.isInteger(chosen) && chosen >= 0
        if (!answered) continue
        answeredTotal += 1
        if (slot) slot.user.answered += 1
        const right = chosen === question.correctIndex
        if (right) {
          correct += 1
          if (slot) slot.user.correct += 1
        }
        const districtId = learnerDistrict.get(attempt.user_id)
        if (districtId) {
          const score = districtScores.get(districtId) || { correct: 0, answered: 0 }
          score.answered += 1
          if (right) score.correct += 1
          districtScores.set(districtId, score)
        }
        const bucket = mistakeBucket(mistakes, `lesson:${row.id}:${question.id}`, {
          text: ru.get(question.id)?.text || question.text || '',
          textKk: kk.get(question.id)?.text || '',
          source: row.title,
          sourceKk: row.title_kk || '',
          kind: 'Урок',
        })
        if (right) bucket.correct += 1
        else bucket.wrong += 1
      }
    }
    totals.attempts += taken
    totals.correct += correct
    totals.answered += answeredTotal
    return {
      id: row.id,
      title: row.title,
      titleKk: row.title_kk || '',
      format: row.format === 'video' ? 'Видео' : 'Презентация',
      groups: groupLabels(row),
      bands: BANDS.filter((band) => row[band.id]).map((band) => band.id),
      attempts: taken,
      learners: learners.size,
      correct,
      answered: answeredTotal,
      rate: rateFrom(correct, answeredTotal),
    }
  })

  for (const district of districts) {
    const score = districtScores.get(district.id) || { correct: 0, answered: 0 }
    district.correct = score.correct
    district.answered = score.answered
    district.rate = rateFrom(score.correct, score.answered)
  }

  const publicQuizzes = []
  const orgScores = new Map()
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

  for (const [lessonId, byOrg] of lessonOrg) {
    if (!lessonId) continue
    for (const [orgId, bucket] of byOrg) {
      const score = orgScores.get(orgId) || { correct: 0, answered: 0 }
      for (const user of bucket.users.values()) {
        score.correct += user.correct
        score.answered += user.answered
      }
      orgScores.set(orgId, score)
    }
  }

  const orgAttempts = new Map()
  const orgActive = new Map()
  for (const byOrg of lessonOrg.values()) {
    for (const [orgId, bucket] of byOrg) {
      orgAttempts.set(orgId, (orgAttempts.get(orgId) || 0) + bucket.attempts)
      const active = orgActive.get(orgId) || new Set()
      for (const userId of bucket.users.keys()) active.add(userId)
      orgActive.set(orgId, active)
    }
  }

  for (const org of organizations) {
    const score = orgScores.get(org.id) || { correct: 0, answered: 0 }
    org.correct = score.correct
    org.answered = score.answered
    org.rate = rateFrom(score.correct, score.answered)
    org.attempts = orgAttempts.get(org.id) || 0
    org.activeLearners = orgActive.get(org.id)?.size || 0
    org.active = activeOrgs.has(org.id)
  }
  activeOrgs.delete(undefined)

  const lessonBands = buildLessonBands(lessonRows, districts, organizations, lessonOrg)
  const quizBands = buildQuizBands(allQuizRows, districts, organizations, quizPrivate, quizPublic)
  const learnerTotal = organizations.reduce((sum, org) => sum + org.learners, 0)

  return {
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
      activeLearners: activeLearners.size,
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
}
