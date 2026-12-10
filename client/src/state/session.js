import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api/index.js'
import { homeFor } from '../lib/roles.js'
import { dropResource } from './resource.js'

const SessionContext = createContext(null)

export function SessionProvider({ children }) {
  const [me, setMe] = useState(undefined)
  const inflight = useRef(null)

  const refresh = useCallback(() => {
    if (!inflight.current) {
      inflight.current = api.me()
        .then((data) => {
          const profile = data.ok ? data : null
          setMe(profile)
          return profile
        })
        .catch(() => {
          setMe(null)
          return null
        })
        .finally(() => {
          inflight.current = null
        })
    }
    return inflight.current
  }, [])

  const clear = useCallback(() => {
    setMe(null)
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const value = useMemo(() => ({ me, refresh, clear }), [me, refresh, clear])
  return createElement(SessionContext.Provider, { value }, children)
}

// undefined — профиль ещё грузится, null — вход не выполнен.
export function useSession() {
  const ctx = useContext(SessionContext)
  const [fallbackMe, setFallbackMe] = useState(undefined)

  useEffect(() => {
    if (ctx) return undefined
    let alive = true
    api.me()
      .then((data) => { if (alive) setFallbackMe(data.ok ? data : null) })
      .catch(() => { if (alive) setFallbackMe(null) })
    return () => { alive = false }
  }, [ctx])

  return ctx ? ctx.me : fallbackMe
}

export function useSessionActions() {
  return useContext(SessionContext)
}

export async function signOut(sessionCtx) {
  try {
    await api.logout()
  } catch {
    // Выход в UI и очистка кеша должны срабатывать даже при сетевой ошибке.
  } finally {
    dropResource()
    sessionCtx?.clear?.()
  }
}

// Если вход уже выполнен, страница входа сразу уводит на главную страницу роли.
export function useLogin(navigate) {
  const ctx = useContext(SessionContext)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (ctx) {
      if (ctx.me?.ok) navigate(homeFor(ctx.me.role), { replace: true })
      return undefined
    }
    let alive = true
    api.me().then((data) => {
      if (alive && data.ok) navigate(homeFor(data.role), { replace: true })
    }).catch(() => {})
    return () => { alive = false }
  }, [ctx, ctx?.me, navigate])

  async function submit(event) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const data = await api.login(login, password)
      dropResource()
      await ctx?.refresh?.()
      navigate(homeFor(data.role))
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return { login, setLogin, password, setPassword, error, pending, submit }
}

export function useRegister(navigate) {
  const ctx = useContext(SessionContext)
  const [roles, setRoles] = useState([{ id: 'learner', label: 'Учащийся' }])
  const [regions, setRegions] = useState([])
  const [allDistricts, setAllDistricts] = useState([])
  const [allOrganizations, setAllOrganizations] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [role, setRole] = useState('learner')
  const [regionId, setRegionId] = useState('')
  const [districtId, setDistrictId] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [grade, setGrade] = useState('')
  const [liter, setLiter] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [created, setCreated] = useState(null)
  const registeredRef = useRef(false)

  useEffect(() => {
    if (ctx?.me?.ok && !registeredRef.current) {
      navigate(homeFor(ctx.me.role), { replace: true })
    }
  }, [ctx?.me, navigate])

  useEffect(() => {
    let alive = true
    if (!ctx) {
      api.me().then((data) => {
        if (alive && data.ok && !registeredRef.current) navigate(homeFor(data.role), { replace: true })
      }).catch(() => {})
    }
    api.registerOptions().then((data) => {
      if (!alive) return
      const nextRoles = data.roles?.length ? data.roles : [{ id: 'learner', label: 'Учащийся' }]
      const nextRegions = data.regions || []
      const nextDistricts = data.districts || []
      const nextOrgs = data.organizations || []
      const firstRegionId = nextRegions[0]?.id || ''
      const firstOrgId = nextOrgs.find((org) => org.regionId === firstRegionId)?.id || ''
      setRoles(nextRoles)
      setRegions(nextRegions)
      setAllDistricts(nextDistricts)
      setAllOrganizations(nextOrgs)
      setRole(nextRoles[0].id)
      setRegionId(firstRegionId)
      setDistrictId('')
      setOrganizationId(firstOrgId)
      setLoaded(true)
    }).catch((err) => {
      if (alive) {
        setLoaded(true)
        setError(err.message)
      }
    })
    return () => { alive = false }
  }, [ctx, navigate])

  const districts = allDistricts.filter((item) => item.regionId === regionId)
  const organizations = allOrganizations.filter((item) => (
    item.regionId === regionId && (!districtId || item.districtId === districtId)
  ))

  function changeRegion(nextRegionId) {
    const nextOrgId = allOrganizations.find((item) => item.regionId === nextRegionId)?.id || ''
    setRegionId(nextRegionId)
    setDistrictId('')
    setOrganizationId(nextOrgId)
  }

  function changeDistrict(nextDistrictId) {
    const nextOrgId = allOrganizations.find((item) => (
      item.regionId === regionId && (!nextDistrictId || item.districtId === nextDistrictId)
    ))?.id || ''
    setDistrictId(nextDistrictId)
    setOrganizationId(nextOrgId)
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const data = await api.register({ role, organizationId, firstName, lastName, grade: Number(grade), liter, password })
      dropResource()
      registeredRef.current = true
      setCreated(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  async function enterCabinet() {
    if (!created) return
    if (created.pending) {
      navigate('/login', { replace: true })
      return
    }
    await ctx?.refresh?.()
    navigate(homeFor(created.role), { replace: true })
  }

  return {
    loaded,
    roles,
    regions,
    districts,
    organizations,
    role,
    setRole,
    regionId,
    changeRegion,
    districtId,
    changeDistrict,
    organizationId,
    setOrganizationId,
    grade,
    setGrade,
    liter,
    setLiter,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    password,
    setPassword,
    error,
    pending,
    created,
    submit,
    enterCabinet,
  }
}
