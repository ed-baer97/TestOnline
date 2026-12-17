import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api/index.js'

export function useHosts(isSuper = false) {
  const [hosts, setHosts] = useState(null)
  const [regions, setRegions] = useState([])
  const [form, setForm] = useState({ displayName: '', login: '', password: '', regionId: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(() => {
    if (!isSuper) {
      return api.hosts().then((data) => {
        setHosts(data.hosts)
      })
    }
    return Promise.all([api.hosts(), api.regions()]).then(([data, regionData]) => {
      setHosts(data.hosts)
      setRegions(regionData.regions || [])
      setForm((current) => ({ ...current, regionId: current.regionId || regionData.regions[0]?.id || '' }))
    })
  }, [isSuper])

  useEffect(() => {
    load().catch((err) => setError(err.message))
  }, [load])

  function patch(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  async function create(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    try {
      await api.createHost(isSuper ? form : {
        displayName: form.displayName,
        login: form.login,
        password: form.password,
      })
      setForm((current) => ({ ...current, displayName: '', login: '', password: '' }))
      setNotice('Ведущий создан. Передайте ему логин и пароль.')
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function saveHost(id, body) {
    await api.updateHost(id, body)
  }

  async function remove(person) {
    setError('')
    setNotice('')
    try {
      await api.deleteHost(person.id)
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return { hosts, regions, form, error, setError, notice, load, patch, create, saveHost, remove }
}
