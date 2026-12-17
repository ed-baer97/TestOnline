import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { dropStatsCache } from './platformStats.js'

const PAGE = 100

function classGroups(sections) {
  const groups = []
  for (const section of sections || []) {
    if (section.kind === 'school') {
      for (const grade of section.grades) {
        if (grade.classes.length) groups.push({ label: grade.label, classes: grade.classes })
      }
    } else {
      for (const track of section.tracks) {
        if (track.classes.length) groups.push({ label: track.name, classes: track.classes })
      }
    }
  }
  return groups
}

// Список тестируемых: фильтр по классу, поиск с задержкой 300 мс, подгрузка по 100.
export function useLearners(initial = {}) {
  const initialClassId = initial?.classId || ''
  const [learners, setLearners] = useState(null)
  const [total, setTotal] = useState(0)
  const [groups, setGroups] = useState([])
  const [filter, setFilter] = useState(() => ({ classId: initialClassId, search: '' }))
  const [searchText, setSearchText] = useState('')
  const [form, setForm] = useState({ displayName: '', login: '', password: '', classId: '' })
  const [bulkMode, setBulkModeState] = useState('list')
  const [bulkClassId, setBulkClassId] = useState(null)
  const [fioText, setFioText] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [imported, setImported] = useState(null)
  const [importing, setImporting] = useState(false)

  const loadGroups = useCallback(() => {
    return api.structure().then((treeData) => {
      const nextGroups = classGroups(treeData.sections)
      const allIds = new Set(nextGroups.flatMap((group) => group.classes.map((item) => item.id)))
      const first = nextGroups[0]?.classes[0]?.id || ''
      setGroups(nextGroups)
      setForm((current) => ({ ...current, classId: allIds.has(current.classId) ? current.classId : first }))
      setBulkClassId((current) => {
        if (current === '') return ''
        if (current && allIds.has(current)) return current
        return first || null
      })
    })
  }, [])

  const loadPage = useCallback((offset = 0) => {
    return api.learners({
      ...filter,
      offset,
      limit: PAGE,
    }).then((data) => {
      setTotal(data.total)
      setLearners((current) => (offset > 0 && current ? [...current, ...data.learners] : data.learners))
    })
  }, [filter])

  function load() {
    return Promise.all([loadGroups(), loadPage(0)])
  }

  useEffect(() => {
    loadGroups().catch((err) => setError(err.message))
  }, [loadGroups])

  useEffect(() => {
    if (!initialClassId) return
    setFilter((current) => (current.classId === initialClassId ? current : { ...current, classId: initialClassId }))
  }, [initialClassId])

  useEffect(() => {
    loadPage(0).catch((err) => setError(err.message))
  }, [loadPage])

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilter((current) => (current.search === searchText.trim() ? current : { ...current, search: searchText.trim() }))
    }, 300)
    return () => clearTimeout(timer)
  }, [searchText])

  function setBulkMode(mode) {
    setBulkModeState(mode)
    if (mode === 'list' && !bulkClassId) {
      const first = groups[0]?.classes[0]?.id || ''
      if (first) setBulkClassId(first)
    }
  }

  function patch(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function create(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      const created = await api.createLearner(form)
      dropStatsCache()
      setForm((current) => ({ ...current, displayName: '', login: '', password: '' }))
      const shownPassword = created.password || form.password
      setNotice(
        shownPassword
          ? `Тестируемый создан. Логин: ${created.login}. Пароль: ${shownPassword}.`
          : 'Тестируемый создан. Передайте логин и пароль.',
      )
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(person) {
    setError('')
    setNotice('')
    try {
      await api.deleteLearner(person.id)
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
      const data = await api.bulkLearners({
        classId: bulkClassId || '',
        text: fioText,
      })
      dropStatsCache()
      setImported(data)
      if (data.created) {
        setFioText('')
        setNotice(`Создано тестируемых: ${data.created}. Сохраните таблицу с паролями: повторно их увидеть нельзя.`)
      }
      await load()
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
      const data = await api.importLearners(file, {
        ...(bulkClassId ? { classId: bulkClassId } : {}),
      })
      dropStatsCache()
      setImported(data)
      if (data.created) setNotice(`Создано тестируемых: ${data.created}. Сохраните таблицу с паролями: повторно их увидеть нельзя.`)
      else if (!data.errors?.length) setNotice('В файле не нашлось новых тестируемых')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setImporting(false)
    }
  }

  async function exportExcel(lang, translateClassLabel) {
    if (!imported?.learners?.length) return null
    return api.exportLearnersExcel({
      learners: imported.learners.map((person) => ({
        ...person,
        classLabel: translateClassLabel(person.classLabel),
      })),
      lang,
    })
  }

  async function saveLearner(id, body) {
    const saved = await api.updateLearner(id, body)
    dropStatsCache()
    return saved
  }

  return {
    learners,
    total,
    groups,
    filter,
    setFilter,
    searchText,
    setSearchText,
    form,
    bulkMode,
    setBulkMode,
    bulkClassId,
    setBulkClassId,
    fioText,
    setFioText,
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
    remove,
    registerList,
    upload,
    exportExcel,
    saveLearner,
  }
}
