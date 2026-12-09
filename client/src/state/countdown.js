import { useEffect, useRef, useState } from 'react'

export function useCountdown(endsAt, serverNow) {
  const [seconds, setSeconds] = useState(null)
  const offsetRef = useRef(0)

  useEffect(() => {
    offsetRef.current = (serverNow || Date.now()) - Date.now()
  }, [serverNow])

  useEffect(() => {
    if (!endsAt) {
      setSeconds(null)
      return undefined
    }
    const tick = () => {
      const next = Math.ceil(Math.max(0, endsAt - (Date.now() + offsetRef.current)) / 1000)
      setSeconds((current) => (current === next ? current : next))
    }
    tick()
    const id = setInterval(tick, 200)
    return () => clearInterval(id)
  }, [endsAt])

  return seconds
}
