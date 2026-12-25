import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import * as employeeGroupsRepo from '../../repositories/employeeGroups.js'
import * as empStatsRepo from '../../repositories/employeeStats.js'
import { mustRegion } from './scope.js'
import {
  applyLessonChoices,
  countedQuizAnswers,
  lessonPack,
  mistakeBucket,
  parseJson,
  parseQuizQuestions,
  rateFrom,
  scoreOf,
} from './statsHelpers.js'

export async function employeeStats(actor, requestedRegionId = null) {
  assertRole(actor, 'regional', 'super')
  const regionId = actor.role === 'regional' ? actor.regionId : requestedRegionId
  if (!regionId) fail('Регион не найден', 404)

  const [
    region,
    groupRows,
    employeeRows,
    employeeStatRows,
    lessonStatRows,
    choiceRows,
    lessonRows,
    quizRows,
    resultRows,
  ] = await Promise.all([
    mustRegion(regionId),
    employeeGroupsRepo.listGroups(regionId),
    empStatsRepo.listRegionEmployees(regionId),
    empStatsRepo.aggregateEmployeeUserStats(regionId),
    empStatsRepo.aggregateEmployeeLessonStats(regionId),
    empStatsRepo.aggregateEmployeeLessonAnswerChoices(regionId),
    empStatsRepo.listEmployeeLessonsForStats(regionId),
    empStatsRepo.listRegionEmployeeQuizzes(regionId),
    empStatsRepo.listRegionEmployeeQuizResults(regionId),
  ])

  const groupById = new Map(groupRows.map((item) => [item.id, item]))
  const statByUser = new Map(employeeStatRows.map((row) => [row.user_id, row]))
  const statByLesson = new Map(lessonStatRows.map((row) => [row.lesson_id, row]))
  const lessonPacks = new Map(lessonRows.map((row) => [row.id, lessonPack(row)]))

  const graded = applyLessonChoices(choiceRows, lessonPacks)
  const mistakes = graded.mistakes

  const employees = employeeRows
    .map((row) => {
      const stat = statByUser.get(row.id)
      const score = scoreOf(graded.users, row.id)
      const group = row.employee_group_id ? groupById.get(row.employee_group_id) : null
      return {
        id: row.id,
        name: row.display_name || row.login,
        login: row.login,
        groupId: row.employee_group_id || '',
        groupName: group?.name || '',
        groupNameKk: group?.nameKk || '',
        attempts: Number(stat?.attempts || 0),
        correct: score.correct,
        answered: score.answered,
        rate: rateFrom(score.correct, score.answered),
        lastAt: stat?.last_at || null,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))

  const totals = {
    attempts: 0,
    correct: 0,
    answered: 0,
    quizRuns: 0,
    quizParticipants: 0,
    quizCorrect: 0,
    quizAnswered: 0,
  }

  const lessons = lessonRows.map((row) => {
    const stat = statByLesson.get(row.id)
    const attempts = Number(stat?.attempts || 0)
    const score = scoreOf(graded.lessons, row.id)
    totals.attempts += attempts
    totals.correct += score.correct
    totals.answered += score.answered
    return {
      id: row.id,
      title: row.title,
      titleKk: row.title_kk || '',
      format: row.format === 'video' ? 'Видео' : 'Презентация',
      attempts,
      learners: Number(stat?.learners || 0),
      correct: score.correct,
      answered: score.answered,
      rate: rateFrom(score.correct, score.answered),
    }
  })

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

  const buildGroupRow = (id, name, nameKk, members) => {
    const correct = members.reduce((sum, person) => sum + person.correct, 0)
    const answered = members.reduce((sum, person) => sum + person.answered, 0)
    return {
      id,
      name,
      nameKk,
      employees: members.length,
      active: members.filter((person) => person.attempts > 0).length,
      attempts: members.reduce((sum, person) => sum + person.attempts, 0),
      correct,
      answered,
      rate: rateFrom(correct, answered),
    }
  }

  const groups = groupRows.map((item) =>
    buildGroupRow(item.id, item.name, item.nameKk, employees.filter((person) => person.groupId === item.id)),
  )
  const ungrouped = employees.filter((person) => !person.groupId)
  if (ungrouped.length) {
    groups.push(buildGroupRow('__none__', 'Без отдела', 'Бөлімсіз', ungrouped))
  }

  return {
    scope: 'employees',
    regionId: region.id,
    title: region.name,
    titleKk: region.nameKk,
    totals: {
      ...totals,
      groups: groupRows.length,
      employees: employees.length,
      activeEmployees: employees.filter((person) => person.attempts > 0).length,
      lessons: lessons.length,
      quizzes: quizzes.length,
      rate: rateFrom(totals.correct, totals.answered),
      quizRate: rateFrom(totals.quizCorrect, totals.quizAnswered),
    },
    groups,
    employees,
    lessons,
    quizzes,
    mistakes: [...mistakes.values()]
      .filter((item) => item.wrong > 0)
      .sort((a, b) => b.wrong - a.wrong || b.correct - a.correct || a.text.localeCompare(b.text, 'ru')),
  }
}
