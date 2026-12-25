import crypto from 'node:crypto'
import { fail } from '../domain/errors.js'
import { readLang } from '../domain/lesson.js'
import { normalizeQuiz } from '../domain/quiz.js'
import { readAudience } from '../domain/structure.js'
import * as quizzesRepo from '../repositories/quizzes.js'

const DEMO = [
  {
    text: 'Столица Франции?',
    timeLimit: 20,
    correctIndex: 0,
    options: [{ text: 'Париж' }, { text: 'Рим' }, { text: 'Берлин' }, { text: 'Мадрид' }],
  },
  {
    text: 'Сколько планет в Солнечной системе?',
    timeLimit: 20,
    correctIndex: 0,
    options: [{ text: '8' }, { text: '9' }, { text: '7' }, { text: '10' }],
  },
  {
    text: 'Какой газ составляет большую часть воздуха?',
    timeLimit: 20,
    correctIndex: 0,
    options: [{ text: 'Азот' }, { text: 'Кислород' }, { text: 'Углекислый газ' }, { text: 'Водород' }],
  },
  {
    text: 'Сколько будет 7 × 8?',
    timeLimit: 10,
    correctIndex: 0,
    options: [{ text: '56' }, { text: '54' }, { text: '64' }, { text: '48' }],
  },
  {
    text: 'Самый большой океан Земли?',
    timeLimit: 20,
    correctIndex: 0,
    options: [{ text: 'Тихий' }, { text: 'Атлантический' }, { text: 'Индийский' }, { text: 'Северный Ледовитый' }],
  },
]

export async function addDemoQuiz(userId) {
  const now = new Date().toISOString()
  const questions = DEMO.map((question) => ({ ...question, id: crypto.randomUUID() }))
  await quizzesRepo.insertQuiz({
    id: crypto.randomUUID(),
    userId,
    title: 'Демо: общий кругозор',
    questions,
    createdAt: now,
    updatedAt: now,
  })
}

export async function listQuizzes(userId) {
  return quizzesRepo.listQuizSummaries(userId)
}

export async function listSuperQuizzes() {
  return quizzesRepo.listSuperQuizSummaries()
}

export async function getLaunchQuiz(id) {
  return quizzesRepo.findSuperQuiz(id)
}

export async function getQuiz(id, userId) {
  return quizzesRepo.findQuiz(id, userId)
}

export async function createQuiz(userId, input) {
  const quiz = normalizeQuiz(input)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  await quizzesRepo.insertQuiz({
    id,
    userId,
    title: quiz.title,
    questions: quiz.questions,
    lang: readLang(input?.lang),
    createdAt: now,
    updatedAt: now,
  })
  return getQuiz(id, userId)
}

export async function updateQuiz(id, userId, input) {
  const quiz = normalizeQuiz(input)
  const now = new Date().toISOString()
  const changes = await quizzesRepo.updateQuiz(id, userId, { title: quiz.title, questions: quiz.questions, updatedAt: now })
  if (changes === 0) return null
  return getQuiz(id, userId)
}

export async function deleteQuiz(id, userId) {
  return (await quizzesRepo.deleteQuiz(id, userId)) > 0
}

export async function listQuizzesForActor(actor, audienceInput = 'education') {
  const audience = readAudience(audienceInput)
  if (actor?.role === 'super') {
    const items = await quizzesRepo.listSuperQuizSummaries(audience)
    return items.map((item) => ({ ...item, editable: true }))
  }
  if (actor?.role === 'regional') {
    const items = await quizzesRepo.listRegionQuizSummaries(actor.regionId, audience)
    return items.map((item) => ({ ...item, editable: item.regionId === actor.regionId }))
  }
  const items = await quizzesRepo.listQuizSummaries(actor?.id)
  return items.map((item) => ({ ...item, editable: true }))
}

export async function listLaunchQuizzesForRegion(regionId, audience = 'education') {
  return quizzesRepo.listRegionQuizSummaries(regionId, audience)
}

export async function getLaunchQuizForRegion(id, regionId, audience = 'education') {
  return quizzesRepo.findLaunchQuizForRegion(id, regionId, audience)
}

export async function getQuizForActor(id, actor, { forEdit = false } = {}) {
  const quiz = await quizzesRepo.findQuizById(id)
  if (!quiz) return null
  if (actor?.role === 'host') {
    if (quiz.userId !== actor.id || quiz.regionId || quiz.audience === 'employees') return null
    return { ...quiz, editable: true }
  }
  if (actor?.role === 'super') {
    if (quiz.ownerRole !== 'super' && !quiz.regionId) return null
    return { ...quiz, editable: true }
  }
  if (actor?.role === 'regional') {
    if (quiz.regionId === actor.regionId) return { ...quiz, editable: true }
    if (quiz.ownerRole === 'super' && !quiz.regionId) {
      if (forEdit) fail('Недостаточно прав', 403)
      return { ...quiz, editable: false }
    }
    return null
  }
  return null
}

export async function createQuizForActor(actor, input) {
  const quiz = normalizeQuiz(input)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const regionId = actor?.role === 'regional' ? actor.regionId : null
  const audience = actor?.role === 'host' ? 'education' : readAudience(input?.audience)
  await quizzesRepo.insertQuiz({
    id,
    userId: actor.id,
    regionId,
    audience,
    title: quiz.title,
    questions: quiz.questions,
    lang: readLang(input?.lang),
    createdAt: now,
    updatedAt: now,
  })
  return getQuizForActor(id, actor)
}

export async function updateQuizForActor(id, actor, input) {
  const existing = await getQuizForActor(id, actor, { forEdit: true })
  if (!existing) return null
  const quiz = normalizeQuiz(input)
  const now = new Date().toISOString()
  const changes = await quizzesRepo.updateQuizById(id, { title: quiz.title, questions: quiz.questions, updatedAt: now })
  if (changes === 0) return null
  return getQuizForActor(id, actor)
}

export async function deleteQuizForActor(id, actor) {
  const existing = await getQuizForActor(id, actor, { forEdit: true })
  if (!existing) return false
  return (await quizzesRepo.deleteQuizById(id)) > 0
}
