import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { dropStatsCache } from './platformStats.js'

const PAGE = 100

export function useEmployees() {
  const [employees, setEmployees] = useState(null)
  const [total, setTotal] = useState(0)
  const [groups, setGroups] = useState([])
  const [filter, setFilter] = useState({ groupId: '', search: '' })
  const [searchText, setSearchText] = useState('')
  const [form, setForm] = useState({ displayName: '', login: '', password: '', employeeGroupId: '' })
  const [bulkMode, setBulkMode] = useState('list')
  const [bulkGroupId, setBulkGroupId] = useState('')
  const [fioText, setFioText] = useState('')
  const [groupForm, setGroupForm] = useState({ name: '', nameKk: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [imported, setImported] = useState(null)
  const [importing, setImporting] = useState(false)

  const loadGroups = useCallback(() => {
    return api.employeeGroups().then((data) => {
      const next = data.groups || []
      setGroups(next)
      const ids = new Set(next.map((item) => item.id))
      setForm((current) => ({ ...current, employeeGroupId: ids.has(current.employeeGroupId) ? current.employeeGroupId : '' }))
      setBulkGroupId((current) => (current && ids.has(current) ? current : ''))
    })
  }, [])

  const loadPage = useCallback((offset = 0) => {
    return api.employees({
      ...filter,
      offset,
      limit: PAGE,
    }).then((data) => {
      setTotal(data.total)
      setEmployees((current) => (offset > 0 && current ? [...current, ...data.employees] : data.employees))
    })
  }, [filter])

  function load() {
    return Promise.all([loadGroups(), loadPage(0)])
  }

  useEffect(() => {
    loadGroups().catch((err) => setError(err.message))
  }, [loadGroups])

  useEffect(() => {
    loadPage(0).catch((err) => setError(err.message))
  }, [loadPage])

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilter((current) => (current.search === searchText.trim() ? current : { ...current, search: searchText.trim() }))
    }, 300)
    return () => clearTimeout(timer)
  }, [searchText])

  function patch(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function create(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await api.createEmployee({
        ...form,
        employeeGroupId: form.employeeGroupId || null,
      })
      dropStatsCache()
      setForm((current) => ({ ...current, displayName: '', login: '', password: '' }))
      const shownPassword = created.password || form.password
      setNotice(
        shownPassword
          ? `Сотрудник создан. Логин: ${created.login}. Пароль: ${shownPassword}.`
          : 'Сотрудник создан. Передайте логин и пароль.',
      )
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function saveEmployee(id, body) {
    await api.updateEmployee(id, {
      displayName: body.displayName,
      password: body.password,
      employeeGroupId: body.employeeGroupId || null,
    })
    dropStatsCache()
  }

  async function remove(person) {
    setError('')
    setNotice('')
    try {
      await api.deleteEmployee(person.id)
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function registerList(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setImported(null)
    setImporting(true)
    try {
      const data = await api.bulkEmployees({
        employeeGroupId: bulkGroupId || null,
        text: fioText,
      })
      setImported(data)
      if (data.created) {
        setFioText('')
        dropStatsCache()
        setNotice(`Создано сотрудников: ${data.created}. Сохраните таблицу с паролями: повторно их увидеть нельзя.`)
        await load()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setImporting(false)
    }
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setNotice('')
    setImported(null)
    setImporting(true)
    try {
      const data = await api.importEmployees(file, {
        employeeGroupId: bulkGroupId || '',
      })
      setImported(data)
      if (data.created) {
        dropStatsCache()
        setNotice(`Создано сотрудников: ${data.created}. Сохраните таблицу с паролями: повторно их увидеть нельзя.`)
        await load()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setImporting(false)
    }
  }

  async function exportExcel(lang = 'ru') {
    if (!imported?.employees?.length) return null
    return api.exportEmployeesExcel({
      employees: imported.employees.map((person) => ({
        groupName: person.groupName || '',
        displayName: person.displayName,
        login: person.login,
        password: person.password,
      })),
      lang,
    })
  }

  async function addGroup(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createEmployeeGroup(groupForm)
      setGroupForm({ name: '', nameKk: '' })
      dropStatsCache()
      await loadGroups()
    } catch (err) {
      setError(err.message)
    }
  }

  async function saveGroup(id, body) {
    await api.updateEmployeeGroup(id, body)
    dropStatsCache()
    await load()
  }

  async function removeGroup(group) {
    setError('')
    setNotice('')
    try {
      await api.deleteEmployeeGroup(group.id)
      if (filter.groupId === group.id) setFilter((current) => ({ ...current, groupId: '' }))
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return {
    employees,
    total,
    groups,
    filter,
    setFilter,
    searchText,
    setSearchText,
    form,
    bulkMode,
    setBulkMode,
    bulkGroupId,
    setBulkGroupId,
    fioText,
    setFioText,
    groupForm,
    setGroupForm,
    error,
    setError,
    notice,
    imported,
    setImported,
    importing,
    loadPage,
    load,
    patch,
    create,
    saveEmployee,
    remove,
    registerList,
    upload,
    exportExcel,
    addGroup,
    saveGroup,
    removeGroup,
  }
}

export function useEmployeeStats(regionId = null) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    api.employeeStats(regionId || null)
      .then((res) => { if (alive) setData(res) })
      .catch((err) => { if (alive) setError(err.message) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [regionId])

  return { data, error, loading }
}
