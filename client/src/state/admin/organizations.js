import { useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { EMPTY_GROUPS } from '../../lib/bands.js'

export const SCHOOL_GROUPS = {
  grades_1_4: true,
  grades_5_9: true,
  grades_10_11: true,
  students: false,
}
import { dropStatsCache } from './platformStats.js'

export function useOrganizations() {
  const [organizations, setOrganizations] = useState(null)
  const [districts, setDistricts] = useState([])
  const [name, setName] = useState('')
  const [nameKk, setNameKk] = useState('')
  const [districtId, setDistrictId] = useState('')
  const [districtName, setDistrictName] = useState('')
  const [districtNameKk, setDistrictNameKk] = useState('')
  const [groups, setGroups] = useState(EMPTY_GROUPS)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)

  function load() {
    return Promise.all([api.organizations(), api.districts()]).then(([data, area]) => {
      setOrganizations(data.organizations)
      setDistricts(area.districts)
      setDistrictId((current) => current || area.districts[0]?.id || '')
    })
  }

  useEffect(() => {
    load().catch((err) => setError(err.message))
  }, [])

  async function create(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createOrganization({
        name,
        nameKk,
        districtId: districts.length ? districtId : undefined,
        groups,
      })
      dropStatsCache()
      setName('')
      setNameKk('')
      setGroups(EMPTY_GROUPS)
      setNotice('Организация создана')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(org) {
    setError('')
    setNotice('')
    try {
      await api.deleteOrganization(org.id)
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function addDistrict(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await api.createDistrict({ name: districtName, nameKk: districtNameKk })
      dropStatsCache()
      setDistrictName('')
      setDistrictNameKk('')
      setDistrictId(created.id)
      setNotice('Район создан')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeDistrict(district) {
    setError('')
    setNotice('')
    try {
      await api.deleteDistrict(district.id)
      dropStatsCache()
      if (districtId === district.id) setDistrictId('')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function seedCatalog() {
    setError('')
    setNotice('')
    try {
      const result = await api.seedCatalog()
      dropStatsCache()
      setNotice(result.already ? 'Каталог уже загружен' : `Загружено школ: ${result.schools}`)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function saveOrganization(id, body) {
    const saved = await api.updateOrganization(id, body)
    dropStatsCache()
    return saved
  }

  async function organizationSaved() {
    setNotice('Организация сохранена')
    setEditing(null)
    await load()
  }

  return {
    organizations,
    districts,
    name,
    setName,
    nameKk,
    setNameKk,
    districtId,
    setDistrictId,
    districtName,
    setDistrictName,
    districtNameKk,
    setDistrictNameKk,
    groups,
    setGroups,
    error,
    setError,
    notice,
    editing,
    setEditing,
    create,
    remove,
    addDistrict,
    removeDistrict,
    seedCatalog,
    saveOrganization,
    organizationSaved,
  }
}

export function useOrgStaff() {
  const [admins, setAdmins] = useState(null)
  const [requests, setRequests] = useState([])
  const [organizations, setOrganizations] = useState([])
  const [form, setForm] = useState({ displayName: '', login: '', password: '', organizationId: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function load() {
    return Promise.all([api.orgAdmins(), api.organizations(), api.orgRequests()]).then(([people, orgs, reqs]) => {
      setAdmins(people.admins)
      setOrganizations(orgs.organizations)
      setRequests(reqs.requests || [])
      setForm((current) => ({
        ...current,
        organizationId: current.organizationId || orgs.organizations[0]?.id || '',
      }))
    })
  }

  useEffect(() => {
    load().catch((err) => setError(err.message))
  }, [])

  function patch(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function create(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createOrgAdmin(form)
      setForm((current) => ({ ...current, displayName: '', login: '', password: '' }))
      setNotice('Администратор создан. Передайте ему логин и пароль.')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(person) {
    setError('')
    setNotice('')
    try {
      await api.deleteOrgAdmin(person.id)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  function saveAdmin(id, body) {
    return api.updateOrgAdmin(id, body)
  }

  async function approveRequest(person) {
    setError('')
    setNotice('')
    try {
      await api.approveOrgRequest(person.id)
      dropStatsCache()
      setNotice('Заявка одобрена')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function rejectRequest(person) {
    setError('')
    setNotice('')
    try {
      await api.rejectOrgRequest(person.id)
      setNotice('Заявка отклонена')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return { admins, requests, organizations, form, error, setError, notice, load, patch, create, remove, saveAdmin, approveRequest, rejectRequest }
}

export function useRegionSchools(regionId) {
  const [organizations, setOrganizations] = useState(null)
  const [districts, setDistricts] = useState([])
  const [name, setName] = useState('')
  const [nameKk, setNameKk] = useState('')
  const [districtId, setDistrictId] = useState('')
  const [districtName, setDistrictName] = useState('')
  const [groups, setGroups] = useState(SCHOOL_GROUPS)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [importing, setImporting] = useState(false)

  function load() {
    if (!regionId) return Promise.resolve()
    return Promise.all([api.organizations(regionId), api.districts(regionId)]).then(([data, area]) => {
      setOrganizations(data.organizations)
      setDistricts(area.districts)
    })
  }

  useEffect(() => {
    let alive = true
    setOrganizations(null)
    if (!regionId) return undefined
    Promise.all([api.organizations(regionId), api.districts(regionId)])
      .then(([data, area]) => {
        if (!alive) return
        setOrganizations(data.organizations)
        setDistricts(area.districts)
      })
      .catch((err) => { if (alive) setError(err.message) })
    return () => { alive = false }
  }, [regionId])

  async function createSchool(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createOrganization({
        regionId,
        name,
        nameKk,
        districtId: districtId || undefined,
        groups,
      })
      dropStatsCache()
      setName('')
      setNameKk('')
      setGroups(SCHOOL_GROUPS)
      setNotice('Школа добавлена')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function addDistrict(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await api.createDistrict({ regionId, name: districtName })
      dropStatsCache()
      setDistrictName('')
      setDistrictId(created.id)
      setNotice('Район создан')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeSchool(org) {
    setError('')
    setNotice('')
    try {
      await api.deleteOrganization(org.id)
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function uploadSchools(file) {
    setError('')
    setNotice('')
    setImporting(true)
    try {
      const result = await api.importSchools(regionId, file)
      dropStatsCache()
      const problems = result.errors?.length ? ` Ошибок: ${result.errors.length}.` : ''
      setNotice(`Добавлено школ: ${result.created}. Уже были: ${result.skipped}.${problems}`)
      await load()
      return result
    } catch (err) {
      setError(err.message)
      return null
    } finally {
      setImporting(false)
    }
  }

  return {
    organizations,
    districts,
    name,
    setName,
    nameKk,
    setNameKk,
    districtId,
    setDistrictId,
    districtName,
    setDistrictName,
    groups,
    setGroups,
    error,
    notice,
    importing,
    createSchool,
    addDistrict,
    removeSchool,
    uploadSchools,
  }
}
