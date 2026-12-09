import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api/index.js'
import { groupLessons } from '../lib/lessons.js'
import {
  advanceSlideState,
  canNavigateToSlide,
  createVideoTracker,
  evaluateVideoProgress,
  lessonLockState,
  lessonTestState,
  maxAllowedSlide,
} from '../lib/lessonProgress.js'

export {
  advanceSlideState,
  canNavigateToSlide,
  createVideoTracker,
  evaluateVideoProgress,
  lessonLockState,
  lessonTestState,
  maxAllowedSlide,
}

// Тест открывается после всех слайдов или всего ролика; в режиме предпросмотра (preview) и после исчерпания попыток доступен сразу.
export function useLessonView(id, viewLang = 'ru', { preview = false } = {}) {
  const [lesson, setLesson] = useState(null)
  const [error, setError] = useState('')
  const [deck, setDeck] = useState(() => ({ index: 0, maxReached: 0, seen: new Set([0]) }))
  const { index, maxReached: maxSlideReached, seen } = deck
  const [videoWatched, setVideoWatched] = useState(false)
  const [videoSeekBlocked, setVideoSeekBlocked] = useState(false)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answers, setAnswers] = useState({})
  const [result, setResult] = useState(null)
  const [pending, setPending] = useState(false)
  const [catalog, setCatalog] = useState(null)
  const videoTrackerRef = useRef(createVideoTracker())
  const seekTimerRef = useRef(null)

  useEffect(() => {
    let alive = true
    api.lessons()
      .then((data) => { if (alive) setCatalog(data.lessons || []) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    setError('')
    setLesson(null)
    setDeck({ index: 0, maxReached: 0, seen: new Set([0]) })
    setVideoWatched(false)
    setVideoSeekBlocked(false)
    videoTrackerRef.current = createVideoTracker()
    if (seekTimerRef.current) {
      clearTimeout(seekTimerRef.current)
      seekTimerRef.current = null
    }
    setQuestionIndex(0)
    setAnswers({})
    setResult(null)
    api.lesson(id, viewLang).then((data) => {
      if (!alive) return
      setLesson(data)
      const last = data.attempts?.last
      if (data.attempts?.locked && last) {
        setResult({ ...last, attempts: data.attempts })
        if (last.results && (!last.lang || last.lang === viewLang)) {
          const picked = {}
          for (const item of last.results) if (item.chosen >= 0) picked[item.questionId] = item.chosen
          setAnswers(picked)
        }
      }
    }).catch((err) => { if (alive) setError(err.message) })
    return () => {
      alive = false
      if (seekTimerRef.current) {
        clearTimeout(seekTimerRef.current)
        seekTimerRef.current = null
      }
    }
  }, [id, viewLang])

  const available = Boolean(lesson?.available)
  const languages = lesson?.languages || { ru: false, kk: false }
  const isVideo = lesson?.format === 'video'
  const slideCount = lesson?.slides?.length || 0
  const slide = !isVideo ? lesson?.slides[index] : null
  const last = slideCount ? slideCount - 1 : 0
  const { locked, lockedLang, lockedOtherLang, sameLangResult } = lessonLockState(result, viewLang)
  const freeBrowse = preview || locked
  const maxSlideAllowed = maxAllowedSlide(slideCount, maxSlideReached, freeBrowse)
  const watched = preview || (locked && !lockedOtherLang) || (isVideo ? videoWatched : slideCount > 0 && maxSlideReached >= last)

  const showSlide = useCallback((nextIndex) => {
    setDeck((current) => {
      const next = advanceSlideState(current, nextIndex, slideCount, freeBrowse)
      return next.blocked ? current : { index: next.index, maxReached: next.maxReached, seen: next.seen }
    })
  }, [slideCount, freeBrowse])

  function handleVideoEvent(type, player) {
    if (!player) return
    const outcome = evaluateVideoProgress(videoTrackerRef.current, {
      type,
      currentTime: player.currentTime,
      duration: player.duration,
      paused: player.paused,
      seeking: player.seeking,
      playbackRate: player.playbackRate,
      nowMs: Date.now(),
    }, { freeBrowse })
    videoTrackerRef.current = outcome.tracker
    if (outcome.revertTo != null && Math.abs(player.currentTime - outcome.revertTo) > 0.05) {
      player.currentTime = outcome.revertTo
    }
    if (outcome.blocked) {
      setVideoSeekBlocked(true)
      if (seekTimerRef.current) clearTimeout(seekTimerRef.current)
      seekTimerRef.current = setTimeout(() => {
        seekTimerRef.current = null
        setVideoSeekBlocked(false)
      }, 3500)
    }
    if (outcome.watched && !videoWatched) {
      setVideoWatched(true)
      setVideoSeekBlocked(false)
      if (seekTimerRef.current) {
        clearTimeout(seekTimerRef.current)
        seekTimerRef.current = null
      }
    }
  }

  function handleVideoRateChange(player) {
    if (!player || freeBrowse || videoWatched) return
    if (player.playbackRate > 2) player.playbackRate = 2
  }

  useEffect(() => {
    function onKey(event) {
      if (!lesson || !lesson.available || lesson.format === 'video' || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowRight') showSlide(Math.min(slideCount - 1, index + 1))
      if (event.key === 'ArrowLeft') showSlide(Math.max(0, index - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lesson, index, slideCount, showSlide])

  async function submit(event) {
    event.preventDefault()
    if (!lesson || !lesson.available || !watched || pending || locked) return
    const missing = lesson.questions.findIndex((question) => answers[question.id] == null)
    if (missing >= 0) {
      setQuestionIndex(missing)
      setError('Ответьте на все вопросы')
      return
    }
    setError('')
    setPending(true)
    try {
      const data = await api.checkLesson(id, lesson.questions.map((question) => ({
        questionId: question.id,
        optionIndex: answers[question.id],
      })), viewLang)
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  const byQuestion = new Map((sameLangResult ? result?.results || [] : []).map((item) => [item.questionId, item]))
  const attemptsLeft = result?.attempts ? result.attempts.max - result.attempts.used : lesson?.attempts ? lesson.attempts.max - lesson.attempts.used : null
  const testStep = lessonTestState(lesson?.questions, answers, questionIndex)
  const visibleCatalog = (catalog || []).filter((item) => item.languages?.[viewLang])
  const ordered = groupLessons(visibleCatalog, viewLang).flatMap((block) => block.lessons)
  const sectionId = lesson?.section?.id || ''
  const sectionLessons = sectionId
    ? ordered.filter((item) => item.section?.id === sectionId)
    : ordered.filter((item) => !item.section)
  const currentPos = ordered.findIndex((item) => item.id === id)
  const nextLesson = currentPos >= 0 && currentPos + 1 < ordered.length ? ordered[currentPos + 1] : null

  function chooseAnswer(questionId, optionIndex) {
    if (locked) return
    setAnswers((current) => ({ ...current, [questionId]: optionIndex }))
    setResult(null)
    setError('')
  }

  return {
    lesson,
    available,
    languages,
    error,
    index,
    seen,
    answers,
    setAnswers,
    result,
    setResult,
    pending,
    setVideoWatched,
    maxSlideAllowed,
    videoSeekBlocked,
    handleVideoEvent,
    handleVideoRateChange,
    showSlide,
    submit,
    isVideo,
    slide,
    last,
    locked,
    lockedLang,
    lockedOtherLang,
    watched,
    byQuestion,
    attemptsLeft,
    ...testStep,
    sectionLessons,
    nextLesson,
    setQuestionIndex,
    chooseAnswer,
  }
}
