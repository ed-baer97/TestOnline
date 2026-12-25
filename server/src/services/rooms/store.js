import crypto from 'node:crypto'
import { deleteLiveRoom, listLiveRoomCodesByClass, listLiveRoomCodesByRegion, readLiveRoom, saveLiveRoom } from '../../repositories/liveRooms.js'
import { onRoomPersist } from './events.js'
import { armTimer, clearTimer, closeQuestion } from './game.js'

const { setTimeout: realSetTimeout, clearTimeout: realClearTimeout } = globalThis

const PUBLIC_AUDIENCE = {
  kind: 'public',
  organizationId: null,
  classId: null,
  band: null,
  organizationName: '',
  organizationNameKk: '',
  classLabel: '',
}

const rooms = new Map()
const classRooms = new Map()
const employeeRooms = new Map()
const ROOM_TTL_MS = 4 * 60 * 60 * 1000
const PODIUM_TTL_MS = 30 * 60 * 1000
const REMEMBER_MS = 1500

const rememberTimers = new Map()
const saveStates = new Map()
const opening = new Map()

onRoomPersist((room) => {
  void remember(room)
})

function indexClassRoom(room) {
  if (room?.audience?.kind !== 'private') return
  if (room.audience.scope === 'employees') {
    const regionId = room.audience.regionId
    if (!regionId) return
    let set = employeeRooms.get(regionId)
    if (!set) {
      set = new Set()
      employeeRooms.set(regionId, set)
    }
    set.add(room.code)
    return
  }
  const classId = room.audience.classId
  if (!classId) return
  let set = classRooms.get(classId)
  if (!set) {
    set = new Set()
    classRooms.set(classId, set)
  }
  set.add(room.code)
}

function unindexClassRoom(code, classId = null, regionId = null) {
  if (regionId) {
    const set = employeeRooms.get(regionId)
    if (set) {
      set.delete(code)
      if (!set.size) employeeRooms.delete(regionId)
    }
  }
  if (classId) {
    const set = classRooms.get(classId)
    if (set) {
      set.delete(code)
      if (!set.size) classRooms.delete(cidSafe(classId))
    }
    return
  }
  for (const [cid, set] of classRooms) {
    if (set.delete(code) && !set.size) classRooms.delete(cid)
  }
  if (!regionId) {
    for (const [rid, set] of employeeRooms) {
      if (set.delete(code) && !set.size) employeeRooms.delete(rid)
    }
  }
}

function cidSafe(classId) {
  return classId
}

export async function createRoom(quiz, audience = null, launcherId = null) {
  let code
  do {
    code = String(crypto.randomInt(100000, 1000000))
  } while (rooms.has(code) || await readLiveRoom(code))

  const room = {
    code,
    hostToken: crypto.randomBytes(24).toString('base64url'),
    launcherId: launcherId || quiz.userId || null,
    quiz: {
      id: quiz.id,
      userId: quiz.userId,
      title: quiz.title,
      questions: quiz.questions.map((question) => ({
        id: question.id,
        text: question.text,
        timeLimit: question.timeLimit,
        correctIndex: question.correctIndex,
        options: question.options.map((option) => ({ text: option.text })),
      })),
    },
    audience: audience?.kind === 'private' ? audience : { ...PUBLIC_AUDIENCE },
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
  rooms.set(code, room)
  indexClassRoom(room)
  await remember(room)
  return room
}

function freeze(room) {
  return {
    code: room.code,
    hostToken: room.hostToken,
    launcherId: room.launcherId || null,
    quiz: room.quiz,
    audience: room.audience || { ...PUBLIC_AUDIENCE },
    status: room.status,
    questionIndex: room.questionIndex,
    questionStartedAt: room.questionStartedAt,
    endsAt: room.endsAt,
    saved: room.saved,
    players: [...room.players.values()].map(({ socketId, ...player }) => player),
    createdAt: room.createdAt,
    podiumAt: room.podiumAt,
    startedAt: room.startedAt || null,
  }
}

function thaw(data) {
  const players = new Map((data.players || []).map((player) => [player.id, { ...player, socketId: null }]))
  const byToken = new Map()
  for (const player of players.values()) {
    if (player.token) byToken.set(player.token, player.id)
  }
  return {
    ...data,
    audience: data.audience?.kind === 'private' ? data.audience : { ...PUBLIC_AUDIENCE },
    timer: null,
    players,
    byToken,
  }
}

function dropTimer(map, code) {
  const timer = map.get(code)
  if (!timer) return
  realClearTimeout(timer)
  map.delete(code)
}

function writeSnapshot(room) {
  const payload = JSON.stringify(freeze(room))
  const updatedAt = new Date().toISOString()
  const isPrivate = room.audience?.kind === 'private'
  const isEmployees = isPrivate && room.audience?.scope === 'employees'
  const classId = isPrivate && !isEmployees ? room.audience.classId : null
  const regionId = isEmployees ? room.audience.regionId : null
  const employeeGroupId = isEmployees ? (room.audience.employeeGroupId || null) : null
  return saveLiveRoom(room.code, payload, updatedAt, classId, room.status, regionId, employeeGroupId).catch((error) => {
    console.error('Не удалось сохранить комнату', error)
  })
}

// Схлопывает параллельные сохранения одной комнаты (write-coalescing):
// пока идёт запись в Postgres, новые вызовы не выстраиваются в длинную цепочку,
// а ждут один общий следующий снимок актуального состояния комнаты.
function enqueueSave(room) {
  const code = room.code
  let state = saveStates.get(code)
  if (!state) {
    state = { inFlight: null, pending: null, latestRoom: room }
    saveStates.set(code, state)
  }
  state.latestRoom = room

  if (!state.inFlight) {
    const run = writeSnapshot(room).finally(() => {
      if (state.inFlight === run) state.inFlight = null
      if (!state.pending && !state.inFlight && saveStates.get(code) === state) {
        saveStates.delete(code)
      }
    })
    state.inFlight = run
    return run
  }

  if (!state.pending) {
    state.pending = state.inFlight.then(async () => {
      const target = state.latestRoom
      state.pending = null
      if (!rooms.has(target.code) && saveStates.get(code) !== state) return
      const run = writeSnapshot(target).finally(() => {
        if (state.inFlight === run) state.inFlight = null
        if (!state.pending && !state.inFlight && saveStates.get(code) === state) {
          saveStates.delete(code)
        }
      })
      state.inFlight = run
      await run
    })
  }
  return state.pending
}

export function scheduleRemember(room) {
  if (rememberTimers.has(room.code)) return
  const timer = realSetTimeout(() => {
    rememberTimers.delete(room.code)
    const live = rooms.get(room.code)
    if (live) void enqueueSave(live)
  }, REMEMBER_MS)
  timer.unref?.()
  rememberTimers.set(room.code, timer)
}

export async function remember(room) {
  dropTimer(rememberTimers, room.code)
  await enqueueSave(room)
}

function forgetRoom(code, classId = null, regionId = null) {
  dropTimer(rememberTimers, code)
  unindexClassRoom(code, classId, regionId)
  const state = saveStates.get(code)
  const tail = state?.pending || state?.inFlight || Promise.resolve()
  saveStates.delete(code)
  opening.delete(code)
  void tail.then(() => deleteLiveRoom(code)).catch((error) => {
    console.error('Не удалось удалить комнату', error)
  })
}

export function evictRoom(code) {
  const key = String(code || '')
  const room = rooms.get(key)
  if (room) {
    clearTimer(room)
    unindexClassRoom(key, room.audience?.classId, room.audience?.regionId)
  } else {
    unindexClassRoom(key)
  }
  dropTimer(rememberTimers, key)
  rooms.delete(key)
  opening.delete(key)
}

export async function flushRooms() {
  for (const room of rooms.values()) clearTimer(room)
  const live = [...rooms.values()]
  await Promise.all(live.map((room) => remember(room)))
  const pending = [...saveStates.values()].flatMap((s) => [s.inFlight, s.pending].filter(Boolean))
  await Promise.allSettled(pending)
  saveStates.clear()
  rooms.clear()
  classRooms.clear()
  employeeRooms.clear()
  opening.clear()
}

function expired(room, now = Date.now()) {
  const finished = room.status === 'podium' && room.podiumAt && now - room.podiumAt > PODIUM_TTL_MS
  return finished || now - room.createdAt > ROOM_TTL_MS
}

function fresh(room) {
  if (!expired(room)) return room
  clearTimer(room)
  rooms.delete(room.code)
  forgetRoom(room.code, room.audience?.classId, room.audience?.regionId)
  return null
}

async function settleQuestion(room) {
  if (room.status === 'question' && room.endsAt && Date.now() >= room.endsAt) {
    if (closeQuestion(room)) await remember(room)
  } else if (room.status === 'question' && room.endsAt && !room.timer) {
    armTimer(room)
  }
}

async function loadRoom(key) {
  const cached = rooms.get(key)
  if (cached) return fresh(cached)
  const payload = await readLiveRoom(key)
  const winner = rooms.get(key)
  if (winner) return fresh(winner)
  if (!payload) return null
  let data
  try {
    data = JSON.parse(payload)
  } catch {
    return null
  }
  const room = thaw(data)
  if (expired(room)) {
    await deleteLiveRoom(key)
    return null
  }
  rooms.set(key, room)
  indexClassRoom(room)
  return room
}

export async function openRoom(code) {
  const key = String(code || '')
  const cached = rooms.get(key)
  if (cached) {
    const active = fresh(cached)
    if (!active) return null
    await settleQuestion(active)
    return active
  }
  if (!opening.has(key)) {
    const task = loadRoom(key).finally(() => opening.delete(key))
    opening.set(key, task)
  }
  const room = await opening.get(key)
  if (!room) return null
  await settleQuestion(room)
  return room
}

export function getRoom(code) {
  return rooms.get(String(code || '')) || null
}

export async function listPrivateForClass(classId) {
  if (!classId) return []
  const candidates = new Set(classRooms.get(classId) || [])
  const rows = await listLiveRoomCodesByClass(classId)
  for (const row of rows) {
    if (row.code) candidates.add(row.code)
  }
  const found = []
  for (const code of candidates) {
    const room = await openRoom(code)
    if (!room || room.audience?.kind !== 'private' || room.audience?.classId !== classId || room.status === 'podium') {
      continue
    }
    found.push({
      code: room.code,
      title: room.quiz.title,
      status: room.status,
      playerCount: room.players.size,
    })
  }
  return found
}

export async function listPrivateForEmployee(regionId, employeeGroupId = null) {
  if (!regionId) return []
  const candidates = new Set(employeeRooms.get(regionId) || [])
  const rows = await listLiveRoomCodesByRegion(regionId)
  for (const row of rows) {
    if (row.code) candidates.add(row.code)
  }
  const found = []
  for (const code of candidates) {
    const room = await openRoom(code)
    if (!room || room.audience?.kind !== 'private' || room.audience?.scope !== 'employees' || room.audience?.regionId !== regionId || room.status === 'podium') {
      continue
    }
    const targetGroupId = room.audience.employeeGroupId || null
    if (targetGroupId && targetGroupId !== employeeGroupId) continue
    found.push({
      code: room.code,
      title: room.quiz.title,
      status: room.status,
      playerCount: room.players.size,
    })
  }
  return found
}

setInterval(() => {
  const now = Date.now()
  for (const [code, room] of rooms) {
    if (expired(room, now)) {
      clearTimer(room)
      rooms.delete(code)
      forgetRoom(code, room.audience?.classId, room.audience?.regionId)
    }
  }
}, 60 * 1000).unref?.()
