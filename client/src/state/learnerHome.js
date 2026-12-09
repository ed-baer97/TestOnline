import { useEffect, useState } from 'react'
import { api } from '../api/index.js'
import { useSession } from './session.js'

const LIVE_POLL_MS = 8000

export function useLearnerHome() {
  const me = useSession()
  const [lessons, setLessons] = useState(null)
  const [live, setLive] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    if (me === undefined) return undefined
    if (!me) {
      setError('Нужен вход')
      return undefined
    }
    let alive = true
    api.lessons()
      .then((data) => { if (alive) setLessons(data.lessons) })
      .catch((err) => { if (alive) setError(err.message) })
    return () => { alive = false }
  }, [me])

  useEffect(() => {
    if (!me) return undefined
    let stop = false
    let timer = null

    async function pull() {
      if (stop || document.visibilityState === 'hidden') return
      try {
        const data = await api.liveQuizzes()
        if (!stop) setLive(data.quizzes || [])
      } catch {
        if (!stop) setLive([])
      }
      if (!stop && document.visibilityState !== 'hidden') {
        timer = setTimeout(pull, LIVE_POLL_MS)
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'hidden') {
        if (timer) {
          clearTimeout(timer)
          timer = null
        }
        return
      }
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      void pull()
    }

    document.addEventListener('visibilitychange', onVisibility)
    void pull()
    return () => {
      stop = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer) clearTimeout(timer)
    }
  }, [me])

  return { me, lessons, live, error }
}
