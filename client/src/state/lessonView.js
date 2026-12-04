import { useEffect, useRef, useState } from 'react'
import { api } from '../api/index.js'
import { groupLessons } from '../lib/lessons.js'

const VIDEO_SEEK_TOLERANCE = 0.5
const VIDEO_MAX_STEP_FALLBACK = 2.0
const VIDEO_MAX_SINGLE_TICK = 5.0

// Проверяет, на каком языке заблокирован пройденный тест относительно выбранного языка просмотра.
export function lessonLockState(result, viewLang) {
  const locked = Boolean(result?.attempts?.locked)
  const lockedLang = locked && result?.lang ? result.lang : null
  const lockedOtherLang = Boolean(locked && lockedLang && lockedLang !== viewLang)
  const sameLangResult = Boolean(result && (!result.lang || result.lang === viewLang))
  return { locked, lockedLang, lockedOtherLang, sameLangResult }
}

export function lessonTestState(questions, answers, currentIndex) {
  const list = Array.isArray(questions) ? questions : []
  const total = list.length
  const questionIndex = total ? Math.min(Math.max(0, currentIndex), total - 1) : 0
  const currentQuestion = total ? list[questionIndex] : null
  const unansweredIndex = list.findIndex((question) => answers[question.id] == null)
  const answeredCount = list.filter((question) => answers[question.id] != null).length
  const allAnswered = total > 0 && unansweredIndex === -1
  return { questionIndex, totalQuestions: total, currentQuestion, unansweredIndex, answeredCount, allAnswered }
}

export function maxAllowedSlide(totalSlides, maxReached, freeBrowse = false) {
  if (!Number.isInteger(totalSlides) || totalSlides <= 0) return 0
  const last = totalSlides - 1
  if (freeBrowse) return last
  return Math.min(last, Math.max(0, maxReached) + 1)
}

export function canNavigateToSlide(targetIndex, totalSlides, maxReached, freeBrowse = false) {
  return Number.isInteger(targetIndex)
    && targetIndex >= 0
    && targetIndex < totalSlides
    && targetIndex <= maxAllowedSlide(totalSlides, maxReached, freeBrowse)
}

export function advanceSlideState(current, targetIndex, totalSlides, freeBrowse = false) {
  if (!canNavigateToSlide(targetIndex, totalSlides, current.maxReached, freeBrowse)) {
    return { ...current, blocked: true }
  }
  const nextSeen = current.seen.has(targetIndex)
    ? current.seen
    : new Set([...current.seen, targetIndex])
  const nextMax = freeBrowse ? current.maxReached : Math.max(current.maxReached, targetIndex)
  return { index: targetIndex, maxReached: nextMax, seen: nextSeen, blocked: false }
}

export function createVideoTracker() {
  return { maxTime: 0, lastTime: 0, lastWallMs: 0, watched: false }
}

export function evaluateVideoProgress(tracker, sample, { freeBrowse = false } = {}) {
  const {
    type,
    currentTime,
    duration,
    paused = false,
    seeking = false,
    playbackRate = 1,
    nowMs = Date.now(),
  } = sample || {}
  if (freeBrowse || tracker.watched) {
    return { tracker, revertTo: null, blocked: false, watched: Boolean(freeBrowse || tracker.watched) }
  }
  const safeTime = Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0
  const hasDuration = Number.isFinite(duration) && duration > 0
  const endThreshold = hasDuration ? Math.min(0.5, duration * 0.25) : 0.5
  const endedThreshold = hasDuration ? Math.min(1.5, duration * 0.35) : 1.5

  if (type === 'play') {
    if (safeTime > tracker.maxTime + VIDEO_SEEK_TOLERANCE) {
      return {
        tracker: { ...tracker, lastTime: tracker.maxTime, lastWallMs: nowMs },
        revertTo: tracker.maxTime,
        blocked: true,
        watched: false,
      }
    }
    return {
      tracker: { ...tracker, lastTime: safeTime, lastWallMs: nowMs },
      revertTo: null,
      blocked: false,
      watched: false,
    }
  }

  if (type === 'seeking' || type === 'seeked') {
    if (safeTime > tracker.maxTime + VIDEO_SEEK_TOLERANCE) {
      return {
        tracker: { ...tracker, lastTime: tracker.maxTime, lastWallMs: nowMs },
        revertTo: tracker.maxTime,
        blocked: true,
        watched: false,
      }
    }
    return {
      tracker: { ...tracker, lastTime: Math.min(safeTime, tracker.maxTime), lastWallMs: nowMs },
      revertTo: null,
      blocked: false,
      watched: false,
    }
  }

  if (type === 'timeupdate') {
    if (seeking || paused) {
      if (safeTime > tracker.maxTime + VIDEO_SEEK_TOLERANCE) {
        return {
          tracker: { ...tracker, lastTime: tracker.maxTime, lastWallMs: nowMs },
          revertTo: tracker.maxTime,
          blocked: true,
          watched: false,
        }
      }
      return {
        tracker: {
          ...tracker,
          lastTime: paused ? Math.min(safeTime, tracker.maxTime) : tracker.lastTime,
          lastWallMs: nowMs,
        },
        revertTo: null,
        blocked: false,
        watched: false,
      }
    }
    const wallSec = tracker.lastWallMs > 0 && nowMs >= tracker.lastWallMs
      ? (nowMs - tracker.lastWallMs) / 1000
      : 0
    const effectiveRate = Math.min(Math.max(Number(playbackRate) || 1, 0.25), 2)
    const allowedAdvance = tracker.lastWallMs > 0
      ? Math.min(Math.max(1.5, wallSec * effectiveRate + 1.0), VIDEO_MAX_SINGLE_TICK)
      : VIDEO_MAX_STEP_FALLBACK
    if (safeTime > tracker.maxTime) {
      if (safeTime - tracker.maxTime > allowedAdvance || safeTime - tracker.lastTime > allowedAdvance) {
        return {
          tracker: { ...tracker, lastTime: tracker.maxTime, lastWallMs: nowMs },
          revertTo: tracker.maxTime,
          blocked: true,
          watched: false,
        }
      }
      const completed = hasDuration && safeTime >= duration - endThreshold
      return {
        tracker: { maxTime: safeTime, lastTime: safeTime, lastWallMs: nowMs, watched: completed },
        revertTo: null,
        blocked: false,
        watched: completed,
      }
    }
    return {
      tracker: { ...tracker, lastTime: safeTime, lastWallMs: nowMs },
      revertTo: null,
      blocked: false,
      watched: false,
    }
  }

  if (type === 'ended') {
    if (hasDuration && tracker.maxTime >= duration - endedThreshold) {
      return {
        tracker: { maxTime: duration, lastTime: duration, lastWallMs: nowMs, watched: true },
        revertTo: null,
        blocked: false,
        watched: true,
      }
    }
    return {
      tracker: { ...tracker, lastTime: tracker.maxTime, lastWallMs: nowMs },
      revertTo: tracker.maxTime,
      blocked: true,
      watched: false,
    }
  }

  return { tracker, revertTo: null, blocked: false, watched: false }
}

// Тест открывается после всех слайдов или всего ролика; в режиме предпросмотра (preview) и после исчерпания попыток доступен сразу.
export function useLessonView(id, viewLang = 'ru', { preview = false } = {}) {
  const [lesson, setLesson] = useState(null)
  const [error, setError] = useState('')
  const [index, setIndex] = useState(0)
  const [maxSlideReached, setMaxSlideReached] = useState(0)
  const [seen, setSeen] = useState(() => new Set([0]))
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
    setIndex(0)
    setMaxSlideReached(0)
    setSeen(new Set([0]))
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

  function showSlide(nextIndex) {
    const next = advanceSlideState({ index, maxReached: maxSlideReached, seen }, nextIndex, slideCount, freeBrowse)
    if (next.blocked) return
    setIndex(next.index)
    setMaxSlideReached(next.maxReached)
    setSeen(next.seen)
  }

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
  }, [lesson, index, maxSlideReached, freeBrowse, slideCount, seen])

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
