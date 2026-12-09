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
