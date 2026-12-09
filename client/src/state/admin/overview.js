import { useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { useSession } from '../session.js'

export function useAdminProfile() {
  const session = useSession()
  const [error, setError] = useState('')

  useEffect(() => {
    if (session === null) setError('Нужен вход')
    else setError('')
  }, [session])

  return { me: session || null, error }
}

export function useDashboard() {
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.dashboard().then(setStats).catch((err) => setError(err.message))
  }, [])

  return { stats, error }
}
