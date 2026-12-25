import { useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import { api } from '../api/index.js'
import { newId } from '../lib/ids.js'
import { forgetPlayerToken, readPlayerToken, savePlayerToken } from './roomTokens.js'
import { useSession } from './session.js'

const FALLBACK_POLL_MS = 1500
const SOCKET_GRACE_MS = 1500

// Телефон игрока: вход по имени и подключение к комнате по Socket.io.
// При обрыве WebSocket автоматически переходит на резервный REST-опрос до восстановления сокета.
export function usePlayerRoom(code) {
  const session = useSession()
  const me = useMemo(() => (session === undefined ? undefined : (session || { ok: false })), [session])
  const [info, setInfo] = useState(null)
  const [missing, setMissing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [state, setState] = useState(null)
  const [online, setOnline] = useState(true)
  const [identity, setIdentity] = useState(() => readPlayerToken(code) || '')
  const autoJoin = useRef(false)
  const socketRef = useRef(null)
  const nameRef = useRef(name)
  nameRef.current = name

  useEffect(() => {
    let alive = true
    autoJoin.current = false
    setInfo(null)
    setMissing(false)
    setError('')
    setState(null)
    setOnline(true)
    setIdentity(readPlayerToken(code) || '')
    api.room(code)
      .then((data) => { if (alive) setInfo(data) })
      .catch(() => { if (alive) setMissing(true) })
    return () => { alive = false }
  }, [code])

  useEffect(() => {
    if (info?.access !== 'private' || !me?.ok || identity || autoJoin.current) return
    autoJoin.current = true
    const token = readPlayerToken(code) || newId()
    savePlayerToken(code, token)
    const displayName = me.displayName || me.login || ''
    nameRef.current = displayName
    setName(displayName)
    setIdentity(token)
  }, [info, me, identity, code])

  useEffect(() => {
    if (!identity) return undefined
    const socket = io({ withCredentials: true })
    socketRef.current = socket
    let stopped = false
    let socketJoined = false
    let restJoined = false
    let fallbackTimer = null
    let graceTimer = null

    const stopFallback = () => {
      if (graceTimer) {
        clearTimeout(graceTimer)
        graceTimer = null
      }
      if (fallbackTimer) {
        clearTimeout(fallbackTimer)
        fallbackTimer = null
      }
    }

    const pollRest = async () => {
      if (stopped || socketJoined) return
      try {
        let next
        if (!restJoined) {
          try {
            next = await api.playRoom(code, identity)
            restJoined = true
          } catch (playErr) {
            if (playErr.message === 'Вы не в комнате') {
              next = await api.joinRoom(code, { name: nameRef.current, playerToken: identity })
              restJoined = true
            } else {
              throw playErr
            }
          }
        } else {
          next = await api.playRoom(code, identity)
        }
        if (stopped || socketJoined) return
        setState(next)
        setOnline(true)
        setError('')
        if (next?.status === 'podium') return
      } catch (err) {
        if (stopped || socketJoined) return
        if (err.message === 'Комната не найдена' || err.message === 'Вы не в комнате' || err.message === 'Игра уже началась' || err.message === 'Комната заполнена' || err.message === 'Такое имя уже занято' || err.message === 'Имя от 2 до 20 символов' || err.message === 'Этот квиз только для выбранного класса. Войдите под своим логином.' || err.message === 'Этот квиз только для сотрудников. Войдите под своим логином.') {
          forgetPlayerToken(code)
          setIdentity('')
          setError(err.message)
          return
        }
        setOnline(false)
      }
      if (!stopped && !socketJoined) {
        fallbackTimer = setTimeout(pollRest, FALLBACK_POLL_MS)
      }
    }

    const startFallback = () => {
      if (stopped || socketJoined || fallbackTimer) return
      fallbackTimer = setTimeout(pollRest, 0)
    }

    graceTimer = setTimeout(() => {
      graceTimer = null
      if (!stopped && !socketJoined) startFallback()
    }, SOCKET_GRACE_MS)

    const join = () => {
      socket.timeout(8000).emit('player:join', { code, name: nameRef.current, playerToken: identity }, (err, res) => {
        if (stopped) return
        if (err) {
          socketJoined = false
          setOnline(false)
          startFallback()
          return
        }
        if (res?.error) {
          socketJoined = false
          stopFallback()
          forgetPlayerToken(code)
          setIdentity('')
          setError(res.error)
          return
        }
        socketJoined = true
        restJoined = true
        stopFallback()
        setOnline(true)
        setError('')
      })
    }

    socket.on('connect', () => {
      join()
    })
    socket.on('connect_error', () => {
      if (stopped) return
      socketJoined = false
      startFallback()
    })
    socket.on('disconnect', () => {
      if (stopped) return
      socketJoined = false
      setOnline(false)
      startFallback()
    })
    socket.on('sync', (next) => {
      if (stopped) return
      socketJoined = true
      restJoined = true
      stopFallback()
      setState(next)
      setOnline(true)
    })

    return () => {
      stopped = true
      stopFallback()
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [code, identity])

  function enter(event) {
    event.preventDefault()
    const nickname = name.trim()
    if (nickname.length < 2) {
      setError('Имя от 2 до 20 символов')
      return
    }
    const token = newId()
    savePlayerToken(code, token)
    setError('')
    setIdentity(token)
  }

  function answer(optionIndex) {
    const socket = socketRef.current
    if (socket?.connected) {
      return new Promise((resolve, reject) => {
        socket.timeout(4000).emit('player:answer', { optionIndex }, (err, res) => {
          if (err) {
            api.answerRoom(code, identity, optionIndex).then(resolve, reject)
          } else {
            resolve(res)
          }
        })
      })
    }
    return api.answerRoom(code, identity, optionIndex)
  }

  return { info, missing, name, setName, error, state, online, identity, me, enter, answer }
}
