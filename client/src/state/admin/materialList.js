import { useEffect, useState } from 'react'
import { api } from '../../api/index.js'
import { dropStatsCache } from './platformStats.js'

export function useMaterialList(audience = 'education') {
  const isEmployees = audience === 'employees'
  const [lessons, setLessons] = useState(null)
  const [sections, setSections] = useState([])
  const [error, setError] = useState('')

  function load() {
    return Promise.all([
      api.lessons(isEmployees ? 'employees' : undefined),
      api.lessonSections(isEmployees ? 'employees' : undefined),
    ])
      .then(([data, sectionsData]) => {
        setLessons(data.lessons)
        setSections(sectionsData.sections)
      })
      .catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audience])

  async function createSection(body) {
    await api.createLessonSection(isEmployees ? { ...body, audience: 'employees' } : body)
    dropStatsCache()
    await load()
  }

  async function saveSection(id, body) {
    await api.updateLessonSection(id, body)
    dropStatsCache()
    await load()
  }

  async function removeSection(id) {
    await api.deleteLessonSection(id)
    dropStatsCache()
    await load()
  }

  async function reorderSection(sectionId, direction, neighborId) {
    try {
      await api.reorderLessonSection(sectionId, neighborId ? { direction, neighborId } : { direction })
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function copyLesson(lessonId, sectionId) {
    const copied = await api.copyLessonToSection(lessonId, sectionId)
    dropStatsCache()
    await load()
    return copied
  }

  async function moveLesson(lessonId, sectionId) {
    try {
      await api.assignLessonSection(lessonId, sectionId)
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function reorderLesson(lessonId, direction, neighborId) {
    try {
      await api.reorderLesson(lessonId, neighborId ? { direction, neighborId } : { direction })
      dropStatsCache()
      await load()
    } catch (err) {
      setError(err.message)
    }
  }

  return { lessons, sections, error, createSection, saveSection, removeSection, reorderSection, copyLesson, moveLesson, reorderLesson }
}

export function useMaterialCatalog() {
  const [lessons, setLessons] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api.lessons()
      .then((data) => { if (alive) setLessons(data.lessons) })
      .catch((err) => { if (alive) setError(err.message) })
    return () => { alive = false }
  }, [])

  return { lessons, error }
}
