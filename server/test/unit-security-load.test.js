import assert from 'node:assert/strict'
import test from 'node:test'
import JSZip from 'jszip'
import { normalizeQuiz } from '../src/domain/quiz.js'
import { inspectZipBuffer } from '../src/domain/zipGuard.js'
import { createTtlCache } from '../src/infrastructure/lruCache.js'
import { closeQuestion, joinPlayer, submitAnswer } from '../src/services/rooms/game.js'
import { createRateLimiter } from '../src/transport/http/rateLimit.js'

test('createRateLimiter: спрей 50 000 ключей не сбрасывает активную блокировку цели', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 5, maxKeys: 100 })
  const now = 1_000_000
  for (let i = 0; i < 5; i += 1) limiter.hit('target.admin', now)
  assert.equal(limiter.isBlocked('target.admin', now), true)

  for (let i = 0; i < 250; i += 1) {
    limiter.hit(`spray.${i}`, now + 10)
  }
  assert.equal(limiter.isBlocked('target.admin', now + 20), true)
})

test('createTtlCache: хранение, обновление LRU и истечение TTL', () => {
  const cache = createTtlCache({ max: 2, ttlMs: 1000 })
  cache.set('a', 1, 100)
  cache.set('b', 2, 100)
  assert.equal(cache.get('a', 200), 1) // обновляет LRU: теперь 'b' самый старый
  cache.set('c', 3, 200)
  assert.equal(cache.get('b', 200), undefined)
  assert.equal(cache.get('a', 200), 1)
  assert.equal(cache.get('a', 1200), undefined)
})

test('комната скрывает очки и правильность ответа до фазы reveal', () => {
  const room = {
    code: '123456',
    hostToken: 'host-secret',
    quiz: {
      id: 'q1',
      userId: 'u1',
      title: 'Проверка',
      questions: [{
        id: 'quest-1',
        text: '2+2?',
        timeLimit: 20,
        correctIndex: 0,
        options: [{ text: '4' }, { text: '5' }],
      }],
    },
    audience: { kind: 'public' },
    status: 'lobby',
    questionIndex: -1,
    questionStartedAt: null,
    endsAt: null,
    timer: null,
    saved: false,
    players: new Map(),
    byToken: new Map(),
    createdAt: Date.now(),
    podiumAt: null,
  }

  const joined = joinPlayer(room, { name: 'Аня', playerToken: 'player-token-anya-0001' })
  assert.ok(joined.player)
  assert.deepEqual(Object.keys(joined.player), [
    'id', 'token', 'userId', 'name', 'score', 'answered', 'answerIndex', 'lastPoints', 'lastCorrect', 'answers', 'online', 'socketId', 'joinedAt',
  ])

  room.status = 'question'
  room.questionIndex = 0
  room.questionStartedAt = Date.now()
  room.endsAt = room.questionStartedAt + 20_000

  const res = submitAnswer(room, joined.player.id, 0)
  assert.deepEqual(res, { ok: true })
  assert.equal(joined.player.score, 0)
  assert.equal(joined.player.answered, true)
  assert.ok(joined.player.lastPoints >= 500)

  assert.equal(closeQuestion(room), true)
  assert.equal(room.status, 'reveal')
  assert.equal(joined.player.score, joined.player.lastPoints)
})

test('inspectZipBuffer защищает от ZIP-бомб по объёму и числу записей', async () => {
  const zip = new JSZip()
  zip.file('big.txt', 'A'.repeat(200_000))
  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
  await assert.rejects(
    () => inspectZipBuffer(buffer, { maxUncompressedBytes: 50_000 }),
    /превышает допустимый предел/,
  )
  await assert.rejects(
    () => inspectZipBuffer(buffer, { maxEntries: 0 }),
    /Слишком много файлов/,
  )
})

test('normalizeQuiz ограничивает длину названия квиза до 200 символов', () => {
  assert.throws(
    () => normalizeQuiz({
      title: 'А'.repeat(201),
      questions: [{ text: 'Вопрос?', timeLimit: 20, correctIndex: 0, options: [{ text: 'Да' }, { text: 'Нет' }] }],
    }),
    /длинее|длиннее/,
  )
})
