import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import { BANDS, classCaption } from '../../domain/structure.js'
import * as classesRepo from '../../repositories/classes.js'
import * as statsRepo from '../../repositories/platformStats.js'
import { mustOrg, mustRegion, orgInRegion } from './scope.js'
import {
  countedQuizAnswers,
  groupLabels,
  mistakeBucket,
  parseJson,
  parseQuizQuestions,
  questionMap,
  rateFrom,
} from './statsHelpers.js'

export async function orgStats(actor, requestedOrgId = null) {
  assertRole(actor, 'org', 'regional', 'super')
  const organizationId = actor.role === 'org' ? actor.organizationId : requestedOrgId
  if (!organizationId) fail('Организация не найдена', 404)
  const org = actor.role === 'regional'
    ? await orgInRegion(organizationId, actor.regionId)
    : await mustOrg(organizationId)
  const [region, classRows, learnerRows, attemptRows, lessonRows, resultRows] = await Promise.all([
    mustRegion(org.regionId),
    classesRepo.listClassesWithLearners([org.id]),
    statsRepo.listOrgLearners(org.id),
    statsRepo.listOrgLessonAttempts(org.id),
    statsRepo.listAllLessons(),
    statsRepo.listOrgPrivateResults(org.id),
  ])
  const quizIds = [...new Set(resultRows.map((row) => row.quiz_id).filter(Boolean))]
  const quizRows = await statsRepo.listQuizzesByIds(quizIds)

  const classById = new Map(classRows.map((item) => [item.id, item]))
  const people = new Map(learnerRows.map((row) => [row.id, {
    id: row.id,
    name: row.display_name || '',
    login: row.login,
    classId: row.class_id || '',
    classCaption: classCaption(classById.get(row.class_id)) || '',
    band: classById.get(row.class_id)?.band || '',
    attempts: 0,
    correct: 0,
    answered: 0,
    lastAt: null,
  }]))

  const attemptsByLesson = new Map()
  for (const row of attemptRows) {
    const list = attemptsByLesson.get(row.lesson_id) || []
    list.push(row)
    attemptsByLesson.set(row.lesson_id, list)
  }

  const mistakes = new Map()
  const totals = { attempts: 0, correct: 0, answered: 0, quizRuns: 0, quizParticipants: 0, quizCorrect: 0, quizAnswered: 0 }
  const lessons = []
  for (const row of lessonRows) {
    const assigned = BANDS.some((band) => org.groups[band.id] && row[band.id])
    const attempts = (attemptsByLesson.get(row.id) || []).filter((attempt) => people.has(attempt.user_id))
    if (!assigned && !attempts.length) continue
    const ru = questionMap(row.questions)
    const kk = questionMap(row.questions_kk)
    const learners = new Set()
    let correct = 0
    let answered = 0
    for (const attempt of attempts) {
      const person = people.get(attempt.user_id)
      learners.add(attempt.user_id)
      person.attempts += 1
      if (!person.lastAt || String(attempt.finished_at) > String(person.lastAt)) person.lastAt = attempt.finished_at
      const pack = attempt.lang === 'kk' && kk.size ? kk : ru
      const given = parseJson(attempt.answers, [])
      if (!Array.isArray(given)) continue
      for (const answer of given) {
        const question = pack.get(answer?.questionId)
        if (!question) continue
        const chosen = Number(answer.chosen)
        if (!Number.isInteger(chosen) || chosen < 0) continue
        const right = chosen === question.correctIndex
        answered += 1
        person.answered += 1
        if (right) {
          correct += 1
          person.correct += 1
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
    totals.attempts += attempts.length
    totals.correct += correct
    totals.answered += answered
    lessons.push({
      id: row.id,
      title: row.title,
      titleKk: row.title_kk || '',
      format: row.format === 'video' ? 'Видео' : 'Презентация',
      groups: groupLabels(row),
      bands: BANDS.filter((band) => row[band.id]).map((band) => band.id),
      attempts: attempts.length,
      learners: learners.size,
      correct,
      answered,
      rate: rateFrom(correct, answered),
    })
  }

  const quizById = new Map(quizRows.map((row) => [row.id, { row, parsed: parseQuizQuestions(row.questions) }]))
  const emptyParsed = { count: 0, byId: new Map() }
  const quizStats = new Map()
  for (const result of resultRows) {
    const entry = quizById.get(result.quiz_id)
    const row = entry?.row || { id: result.quiz_id || result.quiz_title, title: result.quiz_title }
    const byId = entry?.parsed.byId || emptyParsed.byId
    let stat = quizStats.get(row.id)
    if (!stat) {
      stat = { id: row.id, title: row.title, runs: 0, participants: 0, correct: 0, answered: 0, lastAt: null }
      quizStats.set(row.id, stat)
    }
    stat.runs += 1
    const when = result.finished_at || result.started_at
    if (when && (!stat.lastAt || String(when) > String(stat.lastAt))) stat.lastAt = when
    const seated = parseJson(result.players, [])
    if (!Array.isArray(seated)) continue
    for (const player of seated) {
      stat.participants += 1
      const counts = countedQuizAnswers(byId, player)
      stat.correct += counts.correct
      stat.answered += counts.answered
      for (const answer of player.answers || []) {
        const text = answer.question || byId.get(answer.questionId)?.text || ''
        if (!text) continue
        if (answer.chosen == null || String(answer.chosen) === '') continue
        const bucket = mistakeBucket(mistakes, `quiz:${row.id}:${answer.questionId || text}`, {
          text,
          textKk: '',
          source: row.title,
          sourceKk: '',
          kind: 'Квиз',
        })
        if (answer.ok) bucket.correct += 1
        else bucket.wrong += 1
      }
    }
  }
  const quizzes = [...quizStats.values()].map((stat) => ({ ...stat, rate: rateFrom(stat.correct, stat.answered) }))
  for (const quiz of quizzes) {
    totals.quizRuns += quiz.runs
    totals.quizParticipants += quiz.participants
    totals.quizCorrect += quiz.correct
    totals.quizAnswered += quiz.answered
  }

  const learners = [...people.values()]
    .map((person) => ({ ...person, rate: rateFrom(person.correct, person.answered) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  const classes = classRows
    .map((item) => {
      const members = learners.filter((person) => person.classId === item.id)
      const correct = members.reduce((sum, person) => sum + person.correct, 0)
      const answered = members.reduce((sum, person) => sum + person.answered, 0)
      return {
        id: item.id,
        name: item.name,
        caption: classCaption(item),
        band: item.band,
        grade: item.grade,
        trackName: item.trackName || '',
        learners: item.learners,
        active: members.filter((person) => person.attempts > 0).length,
        attempts: members.reduce((sum, person) => sum + person.attempts, 0),
        correct,
        answered,
        rate: rateFrom(correct, answered),
      }
    })
    .sort((a, b) => a.caption.localeCompare(b.caption, 'ru'))

  return {
    scope: 'organization',
    organizationId: org.id,
    regionId: org.regionId,
    title: org.name,
    titleKk: org.nameKk,
    region: region.name,
    regionKk: region.nameKk,
    district: org.districtName,
    districtKk: org.districtNameKk,
    groups: org.groups,
    totals: {
      ...totals,
      classes: classes.length,
      learners: learners.length,
      activeLearners: learners.filter((person) => person.attempts > 0).length,
      lessons: lessons.length,
      quizzes: quizzes.length,
      rate: rateFrom(totals.correct, totals.answered),
      quizRate: rateFrom(totals.quizCorrect, totals.quizAnswered),
    },
    classes,
    learners,
    lessons,
    quizzes,
    mistakes: [...mistakes.values()]
      .filter((item) => item.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong || b.correct - a.correct || a.text.localeCompare(b.text, 'ru')),
  }
}
