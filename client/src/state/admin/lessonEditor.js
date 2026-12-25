import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { api } from '../../api/index.js'
import { BANDS, EMPTY_GROUPS } from '../../lib/bands.js'
import {
  VIDEO_TYPES,
  emptyPack,
  normalizeLoadedQuestions,
  packFromServer,
  packStatus,
  serializeSlides,
} from '../../lib/lessonDrafts.js'
import { dropStatsCache } from './platformStats.js'

function pickBand(value) {
  return BANDS.some((item) => item.id === value) ? value : ''
}

// Редактор урока. После первого сохранения урок обновляется по savedId, а новый адрес подменяет /new.
export function useLessonEditor(id, navigate, initialSectionId = '', initialBand = '', defaultRegionId = null, options = {}) {
  const audience = options?.audience === 'employees' ? 'employees' : 'education'
  const isEmployees = audience === 'employees'
  const basePath = options?.basePath || '/admin/materials'
  const location = useLocation()
  const isNew = !id
  const [title, setTitle] = useState('')
  const [titleKk, setTitleKk] = useState('')
  const [contentLang, setContentLang] = useState('ru')
  const [format, setFormat] = useState('video')
  const [sections, setSections] = useState([])
  const [sectionId, setSectionId] = useState(initialSectionId)
  const [band, setBandState] = useState(() => pickBand(initialBand) || BANDS[0].id)
  const [packs, setPacks] = useState(() => ({ ru: emptyPack(), kk: emptyPack() }))
  const savedId = useRef(id || null)
  const blobsRef = useRef({ ru: '', kk: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [ready, setReady] = useState(isNew)
  const [saving, setSaving] = useState(false)
  const [editable, setEditable] = useState(true)
  const [lessonRegionId, setLessonRegionId] = useState(defaultRegionId || null)
  const [uploadProgress, setUploadProgress] = useState(null)
  const [uploadingLang, setUploadingLang] = useState('')

  const revokeBlob = useCallback((code) => {
    const url = blobsRef.current[code]
    if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
    blobsRef.current[code] = ''
  }, [])

  const revokeBlobs = useCallback(() => {
    revokeBlob('ru')
    revokeBlob('kk')
  }, [revokeBlob])

  function updatePack(code, updater) {
    setPacks((current) => ({
      ...current,
      [code]: typeof updater === 'function' ? updater(current[code]) : updater,
    }))
  }

  function setBand(nextBand) {
    const valid = pickBand(nextBand) || BANDS[0].id
    setBandState(valid)
    setSectionId((current) => {
      if (!current) return ''
      const matched = sections.find((item) => item.id === current)
      return matched?.band && matched.band !== valid ? '' : current
    })
  }

  useEffect(() => {
    savedId.current = id || null
    let alive = true
    setError('')
    setNotice(location.state?.notice || '')
    revokeBlobs()
    api.lessonSections(isEmployees ? 'employees' : undefined).then((data) => {
      if (!alive) return
      setSections(data.sections)
      if (isNew && initialSectionId && !isEmployees) {
        const matched = data.sections.find((item) => item.id === initialSectionId)
        if (matched?.band) setBandState(matched.band)
      }
    }).catch((err) => { if (alive) setError(err.message) })
    if (isNew) {
      setTitle('')
      setTitleKk('')
      setContentLang('ru')
      setFormat('video')
      setEditable(true)
      setLessonRegionId(defaultRegionId || null)
      setSectionId(initialSectionId)
      setBandState(pickBand(initialBand) || BANDS[0].id)
      setPacks({ ru: emptyPack(), kk: emptyPack() })
      setReady(true)
      return () => { alive = false }
    }
    setReady(false)
    api.lesson(id).then((lesson) => {
      if (!alive) return
      setEditable(lesson.editable !== false)
      setLessonRegionId(lesson.regionId || null)
      const ruPack = lesson.packs?.ru || {
        title: lesson.title,
        slides: lesson.slides,
        video: lesson.video,
        questions: lesson.questions,
      }
      const kkPack = lesson.packs?.kk || {
        title: lesson.titleKk,
        slides: [],
        video: null,
        questions: [],
      }
      setTitle(ruPack.title ?? '')
      setTitleKk(kkPack.title ?? '')
      setFormat(lesson.format === 'video' ? 'video' : 'slides')
      setSectionId(lesson.section?.id || '')
      const lessonBand = pickBand(lesson.section?.band)
        || BANDS.find((item) => lesson.groups?.[item.id])?.id
        || BANDS[0].id
      setBandState(lessonBand)
      setPacks({
        ru: packFromServer(lesson.id, 'ru', ruPack),
        kk: packFromServer(lesson.id, 'kk', kkPack),
      })
      setContentLang(!lesson.languages?.ru && lesson.languages?.kk ? 'kk' : 'ru')
      setReady(true)
    }).catch((err) => { if (alive) setError(err.message) })
    return () => { alive = false }
    // Сообщение после сохранения читается один раз. Сброс history state не должен
    // заново грузить урок и стирать его.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isNew, initialSectionId, initialBand, defaultRegionId, isEmployees, revokeBlobs])

  useEffect(() => {
    if (!location.state?.notice) return
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null })
  }, [location.pathname, location.search, location.state?.notice, navigate])

  useEffect(() => () => {
    revokeBlobs()
  }, [revokeBlobs])

  const active = packs[contentLang]
  const slides = active.slides
  const questions = active.questions
  const videoName = active.videoName
  const videoUrl = active.videoUrl

  function setSlides(updater) {
    updatePack(contentLang, (prev) => ({
      ...prev,
      slides: typeof updater === 'function' ? updater(prev.slides) : updater,
    }))
  }

  function setQuestions(updater) {
    updatePack(contentLang, (prev) => ({
      ...prev,
      questions: typeof updater === 'function' ? updater(prev.questions) : updater,
    }))
  }

  function patchSlide(slideId, patch) {
    setSlides((current) => current.map((slide) => (slide.id === slideId ? { ...slide, ...patch } : slide)))
  }

  function moveSlide(slideId, direction) {
    setSlides((current) => {
      const index = current.findIndex((slide) => slide.id === slideId)
      const target = index + direction
      if (index < 0 || target < 0 || target >= current.length) return current
      const next = [...current]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return next
    })
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const targetLang = contentLang
    setError('')
    setNotice('')
    try {
      const data = await api.importPptx(file, targetLang)
      const next = (data.slides || []).map((slide) => (
        slide.kind === 'frame'
          ? { ...slide, lines: slide.lines?.length ? slide.lines : [''], dirty: false }
          : { ...slide, dirty: false }
      ))
      if (!next.length) throw new Error('В презентации нет слайдов')
      updatePack(targetLang, (prev) => ({ ...prev, slides: next }))
      const firstTitle = next.find((slide) => slide.title)?.title
      if (firstTitle) {
        if (targetLang === 'kk') setTitleKk((current) => current.trim() || firstTitle)
        else setTitle((current) => current.trim() || firstTitle)
      }
      setNotice(data.truncated ? `В урок вошли первые ${next.length} слайдов` : `Загружено слайдов: ${next.length}`)
    } catch (err) {
      setError(err.message)
    }
  }

  async function importQuestionsExcel(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const targetLang = contentLang
    setError('')
    setNotice('')
    try {
      const data = await api.importLessonQuestions(file)
      const next = normalizeLoadedQuestions(data.questions)
      updatePack(targetLang, (prev) => ({ ...prev, questions: next }))
      setNotice(`Загружено вопросов: ${data.questions.length}`)
    } catch (err) {
      setError(err.message)
    }
  }

  function pickVideo(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const type = (file.type || '').split(';')[0].toLowerCase()
    if (!VIDEO_TYPES.includes(type)) {
      setError('Нужен ролик MP4, WebM, MOV или OGG')
      return
    }
    if (file.size > 250 * 1024 * 1024) {
      setError('Видео больше 250 МБ')
      return
    }
    setError('')
    revokeBlob(contentLang)
    const nextUrl = URL.createObjectURL(file)
    blobsRef.current[contentLang] = nextUrl
    updatePack(contentLang, (prev) => ({
      ...prev,
      videoFile: file,
      videoName: file.name,
      videoUrl: nextUrl,
      removeVideo: false,
    }))
  }

  function removeVideo() {
    revokeBlob(contentLang)
    updatePack(contentLang, (prev) => ({
      ...prev,
      videoFile: null,
      videoName: '',
      videoUrl: '',
      removeVideo: prev.hasSavedVideo,
    }))
  }

  function clearVersion() {
    revokeBlob(contentLang)
    if (contentLang === 'kk') setTitleKk('')
    else setTitle('')
    updatePack(contentLang, (prev) => ({
      ...emptyPack(),
      hasSavedVideo: prev.hasSavedVideo,
      removeVideo: prev.hasSavedVideo,
    }))
    setError('')
    setNotice('Версия очищена')
  }

  const statuses = {
    ru: packStatus(format, packs.ru),
    kk: packStatus(format, packs.kk),
  }
  const activeTitle = contentLang === 'kk' ? titleKk : title
  const hasContent = Boolean(activeTitle.trim()) || statuses[contentLang] !== 'empty'

  async function save(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (title.trim().length < 2 && titleKk.trim().length < 2) {
      setError('Заполните хотя бы одно название (на русском или казахском)')
      return
    }
    if (!isEmployees) {
      if (!band) {
        setError('Выберите возрастную группу')
        return
      }
      if (!sectionId) {
        setError('Сначала выберите раздел')
        return
      }
    }
    const chosenSection = sections.find((item) => item.id === sectionId)
    if (!isEmployees && chosenSection?.band && chosenSection.band !== band) {
      setError('Раздел относится к другой возрастной группе')
      return
    }
    if (statuses.ru === 'partial') {
      setError(format === 'video' ? 'Для русской версии загрузите видео и заполните тест' : 'Для русской версии заполните презентацию и тест')
      return
    }
    if (statuses.kk === 'partial') {
      setError(format === 'video' ? 'Для казахской версии загрузите видео и заполните тест' : 'Для казахской версии заполните презентацию и тест')
      return
    }
    if (statuses.ru === 'empty' && statuses.kk === 'empty') {
      setError('Заполните хотя бы одну языковую версию (русскую или казахскую)')
      return
    }
    const targetBand = chosenSection?.band || band
    const body = {
      title,
      titleKk,
      format,
      sectionId: sectionId || '',
      ...(isEmployees ? { audience: 'employees' } : { groups: { ...EMPTY_GROUPS, [targetBand]: true } }),
      questions: statuses.ru === 'ready' ? packs.ru.questions : [],
      questionsKk: statuses.kk === 'ready' ? packs.kk.questions : [],
    }
    if (format === 'slides') {
      body.slides = statuses.ru === 'ready' ? serializeSlides(packs.ru.slides) : []
      body.slidesKk = statuses.kk === 'ready' ? serializeSlides(packs.kk.slides) : []
    }
    setSaving(true)
    try {
      const lesson = savedId.current
        ? await api.updateLesson(savedId.current, body)
        : await api.createLesson(body)
      savedId.current = lesson.id
      let latest = lesson
      if (format === 'video') {
        for (const code of ['ru', 'kk']) {
          if (packs[code].videoFile) {
            setUploadingLang(code)
            setUploadProgress(0)
            latest = await api.uploadLessonVideo(lesson.id, packs[code].videoFile, setUploadProgress, code)
          } else if (packs[code].removeVideo && packs[code].hasSavedVideo) {
            latest = await api.deleteLessonVideo(lesson.id, code)
          }
        }
      }
      revokeBlobs()
      if (latest?.packs) {
        const stamp = String(Date.now())
        setPacks({
          ru: packFromServer(latest.id, 'ru', latest.packs.ru, stamp),
          kk: packFromServer(latest.id, 'kk', latest.packs.kk, stamp),
        })
      }
      const savedBand = pickBand(latest?.section?.band) || targetBand
      setBandState(savedBand)
      dropStatsCache()
      const message = 'Урок сохранён'
      if (isNew) navigate(`${basePath}/${lesson.id}`, { replace: true, state: { notice: message } })
      else setNotice(message)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
      setUploadProgress(null)
      setUploadingLang('')
    }
  }

  async function remove() {
    try {
      await api.deleteLesson(id)
      dropStatsCache()
      navigate(isEmployees ? basePath : `${basePath}?band=${encodeURIComponent(band)}`)
    } catch (err) {
      setError(err.message)
    }
  }

  return {
    isNew,
    title,
    setTitle,
    titleKk,
    setTitleKk,
    contentLang,
    setContentLang,
    format,
    setFormat,
    sections,
    sectionId,
    setSectionId,
    band,
    setBand,
    slides,
    setSlides,
    videoName,
    videoUrl,
    saving,
    uploadProgress,
    uploadingLang,
    statuses,
    hasContent,
    questions,
    setQuestions,
    error,
    notice,
    ready,
    editable,
    lessonRegionId,
    patchSlide,
    moveSlide,
    upload,
    importQuestionsExcel,
    pickVideo,
    removeVideo,
    clearVersion,
    save,
    remove,
  }
}
