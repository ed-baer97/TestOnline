import { timingSafeStringEqual } from '../../infrastructure/passwords.js'
import { readSession } from '../../infrastructure/session.js'
import { sessionProfile } from '../../services/accounts.js'
import {
  advance,
  buildBroadcastContext,
  getRoom,
  joinPlayer,
  markOffline,
  onRoomChange,
  openRoom,
  publishRoom,
  remember,
  scheduleRemember,
  submitAnswer,
  viewFor,
} from '../../services/rooms/index.js'
import { createRateLimiter } from '../http/rateLimit.js'

const joinLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 30 })
const HOST_PROGRESS_THROTTLE_MS = 150

function cookieValue(header, name) {
  for (const part of String(header || '').split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) {
      try {
        return decodeURIComponent(rest.join('='))
      } catch {
        return ''
      }
    }
  }
  return ''
}

function socketIp(socket) {
  const forwarded = socket.handshake.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return socket.handshake.address || 'unknown'
}

// Сокеты индексированы по коду комнаты: изменение одной комнаты не перебирает сокеты других комнат.
const socketsByRoom = new Map()
const hostThrottle = new Map()

function unbindRoom(socket) {
  const prev = socket.data?.boundCode
  if (!prev) return
  const set = socketsByRoom.get(prev)
  if (set) {
    set.delete(socket)
    if (!set.size) socketsByRoom.delete(prev)
  }
  socket.data.boundCode = null
}

function bindRoom(socket, code) {
  if (socket.data?.boundCode === code) return
  unbindRoom(socket)
  let set = socketsByRoom.get(code)
  if (!set) {
    set = new Set()
    socketsByRoom.set(code, set)
  }
  set.add(socket)
  socket.data.boundCode = code
}

function clearHostThrottle(code) {
  const entry = hostThrottle.get(code)
  if (!entry) return
  if (entry.timer) clearTimeout(entry.timer)
  hostThrottle.delete(code)
}

function emitHostSync(room) {
  const set = socketsByRoom.get(room.code)
  if (!set?.size) return
  let ctx = null
  for (const socket of set) {
    if (socket.data?.role !== 'host') continue
    if (!ctx) ctx = buildBroadcastContext(room)
    socket.emit('sync', viewFor(room, socket.data, ctx))
  }
}

function push(room, meta = { kind: 'full' }) {
  const set = socketsByRoom.get(room.code)
  if (!set?.size) {
    clearHostThrottle(room.code)
    return
  }

  // Во время вопроса ответ одного игрока не меняет состояние других 299 игроков:
  // ответивший получает обновление сразу, а ведущий — с троттлингом 150 мс (ведущий первый кадр получает мгновенно).
  if (meta?.kind === 'answer' && room.status === 'question') {
    const ctx = buildBroadcastContext(room)
    if (meta.actorPlayerId) {
      for (const socket of set) {
        if (socket.data?.role === 'player' && socket.data.playerId === meta.actorPlayerId) {
          socket.emit('sync', viewFor(room, socket.data, ctx))
        }
      }
    }
    const now = Date.now()
    let throttle = hostThrottle.get(room.code)
    if (!throttle) {
      throttle = { lastAt: 0, timer: null, room }
      hostThrottle.set(room.code, throttle)
    }
    throttle.room = room
    const elapsed = now - throttle.lastAt
    if (elapsed >= HOST_PROGRESS_THROTTLE_MS) {
      if (throttle.timer) {
        clearTimeout(throttle.timer)
        throttle.timer = null
      }
      throttle.lastAt = now
      emitHostSync(room)
    } else if (!throttle.timer) {
      throttle.timer = setTimeout(() => {
        throttle.timer = null
        throttle.lastAt = Date.now()
        const current = getRoom(room.code) || throttle.room
        if (current) emitHostSync(current)
      }, HOST_PROGRESS_THROTTLE_MS - elapsed)
      throttle.timer.unref?.()
    }
    return
  }

  clearHostThrottle(room.code)
  const ctx = buildBroadcastContext(room)
  for (const socket of set) {
    socket.emit('sync', viewFor(room, socket.data, ctx))
  }
}

let subscribed = false

export function attachRealtime(io) {
  if (!subscribed) {
    onRoomChange(push)
    subscribed = true
  }

  io.on('connection', (socket) => {
    const ip = socketIp(socket)

    socket.on('host:join', async ({ code, hostToken } = {}, ack) => {
      try {
        if (joinLimiter.isBlocked(ip)) {
          ack?.({ error: 'Слишком много запросов. Попробуйте через минуту' })
          return
        }
        const room = getRoom(code) || await openRoom(code)
        if (!room || !timingSafeStringEqual(room.hostToken, hostToken)) {
          joinLimiter.hit(ip)
          ack?.({ error: 'Комната не найдена или сессия ведущего устарела' })
          return
        }
        joinLimiter.reset(ip)
        socket.data.role = 'host'
        socket.data.code = room.code
        bindRoom(socket, room.code)
        socket.join(room.code)
        ack?.({ ok: true })
        publishRoom(room)
      } catch (error) {
        console.error(error)
        ack?.({ error: 'Ошибка сервера' })
      }
    })

    socket.on('player:join', async ({ code, name, playerToken } = {}, ack) => {
      try {
        if (joinLimiter.isBlocked(ip)) {
          ack?.({ error: 'Слишком много запросов. Попробуйте через минуту' })
          return
        }
        const room = getRoom(code) || await openRoom(code)
        if (!room) {
          joinLimiter.hit(ip)
          ack?.({ error: 'Комната не найдена' })
          return
        }
        const session = readSession(cookieValue(socket.handshake.headers.cookie, 'session'))
        const user = session?.userId ? await sessionProfile(session) : null
        const result = joinPlayer(room, { name, playerToken, user })
        if (result.error) {
          ack?.({ error: result.error })
          return
        }
        joinLimiter.reset(ip)
        result.player.online = true
        result.player.socketId = socket.id
        socket.data.role = 'player'
        socket.data.code = room.code
        socket.data.playerId = result.player.id
        bindRoom(socket, room.code)
        socket.join(room.code)
        scheduleRemember(room)
        ack?.({ ok: true, name: result.player.name })
        publishRoom(room)
      } catch (error) {
        console.error(error)
        ack?.({ error: 'Ошибка сервера' })
      }
    })

    socket.on('host:advance', async (ack) => {
      try {
        const room = getRoom(socket.data.code) || await openRoom(socket.data.code)
        if (socket.data.role !== 'host' || !room) {
          ack?.({ error: 'Нет доступа' })
          return
        }
        if (!advance(room)) {
          ack?.({ error: 'Сейчас это действие недоступно' })
          return
        }
        await remember(room)
        ack?.({ ok: true, status: room.status })
        publishRoom(room)
      } catch (error) {
        console.error(error)
        ack?.({ error: 'Ошибка сервера' })
      }
    })

    socket.on('player:answer', async ({ optionIndex } = {}, ack) => {
      try {
        const room = getRoom(socket.data.code) || await openRoom(socket.data.code)
        if (socket.data.role !== 'player' || !room) {
          ack?.({ error: 'Вы не в комнате' })
          return
        }
        const result = submitAnswer(room, socket.data.playerId, optionIndex)
        if (result.ok) scheduleRemember(room)
        ack?.(result)
        if (result.ok) publishRoom(room, { kind: 'answer', actorPlayerId: socket.data.playerId })
      } catch (error) {
        console.error(error)
        ack?.({ error: 'Ошибка сервера' })
      }
    })

    socket.on('disconnect', () => {
      unbindRoom(socket)
      const room = getRoom(socket.data.code)
      if (!room || socket.data.role !== 'player') return
      if (markOffline(room, socket.data.playerId, socket.id)) publishRoom(room)
    })
  })
}
