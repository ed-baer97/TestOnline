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
  const [kinds, setKinds] = useState([
    { id: 'school', label: 'Учащийся (1–11 кл.)' },
    { id: 'student', label: 'Студент' },
  ])
  const [regions, setRegions] = useState([])
  const [allDistricts, setAllDistricts] = useState([])
  const [allOrganizations, setAllOrganizations] = useState([])
  const [allTracks, setAllTracks] = useState([])
  const [allStudentClasses, setAllStudentClasses] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [role, setRole] = useState('learner')
  const [kind, setKind] = useState('school')
  const [regionId, setRegionId] = useState('')
  const [districtId, setDistrictId] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [grade, setGrade] = useState('')
  const [liter, setLiter] = useState('')
  const [trackId, setTrackId] = useState('')
  const [trackName, setTrackName] = useState('')
  const [classId, setClassId] = useState('')
  const [groupName, setGroupName] = useState('')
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
      const nextKinds = data.kinds?.length ? data.kinds : [
        { id: 'school', label: 'Учащийся (1–11 кл.)' },
        { id: 'student', label: 'Студент' },
      ]
      const nextRegions = data.regions || []
      const nextDistricts = data.districts || []
      const nextOrgs = data.organizations || []
      const nextTracks = data.tracks || []
      const nextClasses = data.studentClasses || []
      const firstRegionId = nextRegions[0]?.id || ''
      const firstOrg = nextOrgs.find((org) => org.regionId === firstRegionId && hasKindGroup(org, 'school'))
      setRoles(nextRoles)
      setKinds(nextKinds)
      setRegions(nextRegions)
      setAllDistricts(nextDistricts)
      setAllOrganizations(nextOrgs)
      setAllTracks(nextTracks)
      setAllStudentClasses(nextClasses)
      setRole(nextRoles[0].id)
      setRegionId(firstRegionId)
      setDistrictId('')
      setOrganizationId(firstOrg?.id || '')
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
  const orgsInArea = allOrganizations.filter((item) => (
    item.regionId === regionId && (!districtId || item.districtId === districtId)
  ))
  const organizations = orgsInArea.filter((item) => hasKindGroup(item, kind))

  const tracks = allTracks.filter((item) => item.organizationId === organizationId)
  const studentClasses = trackId && trackId !== '__custom__'
    ? allStudentClasses.filter((item) => item.organizationId === organizationId && item.trackId === trackId)
    : []

  function pickDefaultOrg(nextRegionId, nextDistrictId, nextKind) {
    const area = allOrganizations.filter((item) => (
      item.regionId === nextRegionId && (!nextDistrictId || item.districtId === nextDistrictId)
    ))
    return area.find((item) => hasKindGroup(item, nextKind))?.id || ''
  }

  function syncStudentDefaults(nextOrgId) {
    const orgTracks = allTracks.filter((item) => item.organizationId === nextOrgId)
    const firstTrackId = orgTracks[0]?.id || '__custom__'
    const firstClassId = orgTracks[0]
      ? (allStudentClasses.find((item) => item.organizationId === nextOrgId && item.trackId === firstTrackId)?.id || '__custom__')
      : '__custom__'
    setTrackId(firstTrackId)
    setTrackName('')
    setClassId(firstClassId)
    setGroupName('')
  }

  function changeKind(nextKind) {
    setKind(nextKind)
    const nextOrgId = pickDefaultOrg(regionId, districtId, nextKind)
    setOrganizationId(nextOrgId)
    if (nextKind === 'student') syncStudentDefaults(nextOrgId)
  }

  function changeRegion(nextRegionId) {
    const nextOrgId = pickDefaultOrg(nextRegionId, '', kind)
    setRegionId(nextRegionId)
    setDistrictId('')
    setOrganizationId(nextOrgId)
    if (kind === 'student') syncStudentDefaults(nextOrgId)
  }

  function changeDistrict(nextDistrictId) {
    const nextOrgId = pickDefaultOrg(regionId, nextDistrictId, kind)
    setDistrictId(nextDistrictId)
    setOrganizationId(nextOrgId)
    if (kind === 'student') syncStudentDefaults(nextOrgId)
  }

  function changeOrganization(nextOrgId) {
    setOrganizationId(nextOrgId)
    if (kind === 'student') syncStudentDefaults(nextOrgId)
  }

  function changeTrack(nextTrackId) {
    setTrackId(nextTrackId)
    setTrackName('')
    if (nextTrackId && nextTrackId !== '__custom__') {
      const firstClass = allStudentClasses.find((item) => item.organizationId === organizationId && item.trackId === nextTrackId)
      setClassId(firstClass?.id || '__custom__')
    } else {
      setClassId('__custom__')
    }
    setGroupName('')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const payload = kind === 'student'
        ? {
            role,
            kind: 'student',
            organizationId,
            firstName,
            lastName,
            ...(trackId && trackId !== '__custom__' ? { trackId } : { trackName }),
            ...(classId && classId !== '__custom__' && trackId !== '__custom__' ? { classId } : { groupName }),
            password,
          }
        : {
            role,
            kind: 'school',
            organizationId,
            firstName,
            lastName,
            grade: Number(grade),
            liter,
            password,
          }
      const data = await api.register(payload)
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
    await ctx?.refresh?.()
    navigate(homeFor(created.role), { replace: true })
  }

  return {
    loaded,
    roles,
    kinds,
    kind,
    changeKind,
    regions,
    districts,
    organizations,
    tracks,
    studentClasses,
    role,
    setRole,
    regionId,
    changeRegion,
    districtId,
    changeDistrict,
    organizationId,
    changeOrganization,
    grade,
    setGrade,
    liter,
    setLiter,
    trackId,
    changeTrack,
    trackName,
    setTrackName,
    classId,
    setClassId,
    groupName,
    setGroupName,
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

function hasKindGroup(org, kind) {
  const g = org?.groups
  if (!g) return true
  if (kind === 'student') return Boolean(g.students)
  return Boolean(g.grades_1_4 || g.grades_5_9 || g.grades_10_11)
}
