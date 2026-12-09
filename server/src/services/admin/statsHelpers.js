import { BANDS } from '../../domain/structure.js'
import * as statsRepo from '../../repositories/platformStats.js'

export function rateOf(score) {
  if (!score?.answered) return null
  return Math.round((score.correct / score.answered) * 100)
}

export function rateFrom(correct, answered) {
  return answered ? Math.round((correct / answered) * 100) : null
}

export function percentCell(correct, answered) {
  if (!answered) return '—'
  return `${Math.round((correct / answered) * 100)}%`
}

export function addScore(store, key, right) {
  const score = store.get(key) || { correct: 0, answered: 0 }
  score.answered += 1
  if (right) score.correct += 1
  store.set(key, score)
}

export function answeredOf(store, key) {
  return store.get(key)?.answered || 0
}

export function groupLabels(row) {
  return BANDS.filter((band) => row[band.id]).map((band) => band.label)
}

export function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value || '')
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

export function questionMap(value) {
  const list = parseJson(value, [])
  const map = new Map()
  if (!Array.isArray(list)) return map
  for (const question of list) {
    if (question && typeof question.id === 'string') map.set(question.id, question)
  }
  return map
}

export function parseQuizQuestions(value) {
  const parsed = parseJson(value, [])
  const list = Array.isArray(parsed) ? parsed : []
  const byId = new Map(list.filter((item) => item?.id).map((item) => [item.id, item]))
  return { count: list.length, byId }
}

export function mistakeBucket(store, key, seed) {
  if (!store.has(key)) store.set(key, { ...seed, wrong: 0, correct: 0 })
  return store.get(key)
}

export function lessonPack(row) {
  return { row, ru: questionMap(row.questions), kk: questionMap(row.questions_kk) }
}

export function scoreOf(store, key) {
  return store.get(key) || { correct: 0, answered: 0 }
}

function bumpScore(store, key, right, count) {
  if (!key) return
  let score = store.get(key)
  if (!score) {
    score = { correct: 0, answered: 0 }
    store.set(key, score)
  }
  score.answered += count
  if (right) score.correct += count
}

// Доли верных и таблица ошибок смотрят на один и тот же текущий ключ вопроса.
export function applyLessonChoices(choices, packs) {
  const lessons = new Map()
  const orgs = new Map()
  const districts = new Map()
  const regions = new Map()
  const lessonOrgs = new Map()
  const users = new Map()
  const mistakes = new Map()
  for (const choice of choices || []) {
    const pack = packs.get(choice.lesson_id)
    if (!pack) continue
    const questions = choice.lang === 'kk' && pack.kk.size ? pack.kk : pack.ru
    const question = questions.get(choice.question_id)
    if (!question) continue
    const chosen = Number(choice.chosen)
    if (!Number.isInteger(chosen) || chosen < 0) continue
    const count = Number(choice.cnt || 0)
    if (!count) continue
    const right = chosen === question.correctIndex
    bumpScore(lessons, choice.lesson_id, right, count)
    if (choice.organization_id) {
      bumpScore(orgs, choice.organization_id, right, count)
      bumpScore(lessonOrgs, `${choice.lesson_id}\0${choice.organization_id}`, right, count)
    }
    if (choice.district_id) bumpScore(districts, choice.district_id, right, count)
    if (choice.region_id) bumpScore(regions, choice.region_id, right, count)
    if (choice.user_id) bumpScore(users, choice.user_id, right, count)
    const bucket = mistakeBucket(mistakes, `lesson:${pack.row.id}:${question.id}`, {
      text: pack.ru.get(question.id)?.text || question.text || '',
      textKk: pack.kk.get(question.id)?.text || '',
      source: pack.row.title,
      sourceKk: pack.row.title_kk || '',
      kind: 'Урок',
    })
    if (right) bucket.correct += count
    else bucket.wrong += count
  }
  return { lessons, orgs, districts, regions, lessonOrgs, users, mistakes }
}

export async function lessonScores(userIds) {
  const scores = new Map()
  if (!userIds.length) return scores
  const attempts = await statsRepo.listLessonAttemptsByUsers(userIds)
  if (!attempts.length) return scores
  const lessonIds = [...new Set(attempts.map((row) => row.lesson_id))]
  const lessons = await statsRepo.listLessonsByIds(lessonIds)
  const packs = new Map(lessons.map((row) => [row.id, { ru: questionMap(row.questions), kk: questionMap(row.questions_kk) }]))
  for (const attempt of attempts) {
    const pack = packs.get(attempt.lesson_id)
    if (!pack) continue
    const score = scores.get(attempt.user_id) || { correct: 0, answered: 0 }
    score.attempts = (score.attempts || 0) + 1
    if (!score.lastAt || String(attempt.finished_at) > String(score.lastAt)) score.lastAt = attempt.finished_at
    scores.set(attempt.user_id, score)
    const questions = attempt.lang === 'kk' && pack.kk.size ? pack.kk : pack.ru
    const given = parseJson(attempt.answers, [])
    if (!Array.isArray(given)) continue
    for (const answer of given) {
      const question = questions.get(answer?.questionId)
      if (!question) continue
      const chosen = Number(answer.chosen)
      if (!Number.isInteger(chosen) || chosen < 0) continue
      addScore(scores, attempt.user_id, chosen === question.correctIndex)
    }
  }
  return scores
}

export function countedQuizAnswers(byId, player) {
  let correct = 0
  let answered = 0
  for (const answer of player?.answers || []) {
    const known = byId.get(answer.questionId)
    const text = answer.question || known?.text || ''
    if (!text) continue
    const chosen = answer.chosen
    if (chosen == null || String(chosen) === '') continue
    answered += 1
    if (answer.ok) correct += 1
  }
  return { correct, answered }
}

export function tallyQuiz(row, parsedQuestions, runs, access, mistakes, orgScores) {
  const { count: questionCount, byId } = parsedQuestions
  const players = []
  let correct = 0
  let answeredTotal = 0
  const kind = access === 'private' ? 'Приватный' : 'Публичный'
  for (const result of runs) {
    const seated = parseJson(result.players, [])
    if (!Array.isArray(seated)) continue
    for (const player of seated) {
      players.push(player)
      for (const answer of player.answers || []) {
        const known = byId.get(answer.questionId)
        const text = answer.question || known?.text || ''
        if (!text) continue
        const chosen = answer.chosen
        const answered = chosen != null && String(chosen) !== ''
        if (!answered) continue
        answeredTotal += 1
        const right = Boolean(answer.ok)
        if (right) correct += 1
        if (access === 'private' && result.organization_id) {
          const score = orgScores.get(result.organization_id) || { correct: 0, answered: 0 }
          score.answered += 1
          if (right) score.correct += 1
          orgScores.set(result.organization_id, score)
          continue
        }
        const bucket = mistakeBucket(mistakes, `quiz:${row.id}:${access}:${answer.questionId || text}`, {
          text,
          textKk: '',
          source: row.title,
          sourceKk: '',
          kind,
        })
        if (right) bucket.correct += 1
        else bucket.wrong += 1
      }
    }
  }
  return {
    id: row.id,
    title: row.title,
    questionCount,
    runs: runs.length,
    participants: players.length,
    correct,
    answered: answeredTotal,
    rate: rateFrom(correct, answeredTotal),
  }
}
