import { BANDS, EMPTY_GROUPS } from './bands.js'
import { newId } from './ids.js'

export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg']

export function initialGroups(band) {
  if (band && BANDS.some((item) => item.id === band)) {
    return { ...EMPTY_GROUPS, [band]: true }
  }
  return { ...EMPTY_GROUPS }
}

export function blankFrame() {
  return { id: newId(), kind: 'frame', tone: 'orbit', kicker: '', title: '', lines: [''] }
}

export function blankQuestion() {
  return {
    id: newId(),
    text: '',
    correctIndex: 0,
    options: [{ text: '' }, { text: '' }, { text: '' }, { text: '' }],
  }
}

export function emptyPack() {
  return {
    slides: [blankFrame()],
    questions: [blankQuestion()],
    videoFile: null,
    videoName: '',
    videoUrl: '',
    hasSavedVideo: false,
    removeVideo: false,
  }
}

export function normalizeLoadedSlides(list) {
  const source = Array.isArray(list) && list.length ? list : [blankFrame()]
  return source.map((slide) => (
    slide.kind === 'frame'
      ? { ...slide, lines: slide.lines?.length ? slide.lines : [''], dirty: false }
      : { ...slide, dirty: false }
  ))
}

export function normalizeLoadedQuestions(list) {
  const source = Array.isArray(list) && list.length ? list : [blankQuestion()]
  return source.map((question) => ({
    ...question,
    options: [...(question.options || []), { text: '' }, { text: '' }, { text: '' }, { text: '' }].slice(0, 4),
  }))
}

export function packFromServer(lessonId, code, pack, stamp = '') {
  const hasVideo = Boolean(pack?.video)
  return {
    slides: normalizeLoadedSlides(pack?.slides),
    questions: normalizeLoadedQuestions(pack?.questions),
    videoFile: null,
    videoName: pack?.video?.name || '',
    videoUrl: hasVideo ? `/api/lessons/${lessonId}/media?lang=${code}${stamp ? `&v=${stamp}` : ''}` : '',
    hasSavedVideo: hasVideo,
    removeVideo: false,
  }
}

export function isBlankSlides(list) {
  if (!Array.isArray(list) || list.length === 0) return true
  return list.every((slide) => {
    if (slide?.kind === 'image') return !slide.fileId && !slide.dataUrl && !String(slide.caption || '').trim()
    return !String(slide?.title || '').trim()
      && !(Array.isArray(slide?.lines) && slide.lines.some((line) => String(line || '').trim()))
      && !slide?.dataUrl
      && !slide?.imageFileId
  })
}

export function isBlankQuestions(list) {
  if (!Array.isArray(list) || list.length === 0) return true
  return list.every((question) => {
    if (String(question?.text || '').trim()) return false
    const options = Array.isArray(question?.options) ? question.options : []
    return options.every((option) => !String(option?.text || '').trim())
  })
}

export function packStatus(format, pack) {
  const hasQ = !isBlankQuestions(pack.questions)
  const hasMedia = format === 'video'
    ? Boolean(pack.videoFile || (pack.hasSavedVideo && !pack.removeVideo))
    : !isBlankSlides(pack.slides)
  if (!hasMedia && !hasQ) return 'empty'
  if (hasMedia && hasQ) return 'ready'
  return 'partial'
}

export function serializeSlides(list) {
  return list.map((slide) => {
    if (slide.kind === 'frame') {
      const item = { id: slide.id, kind: 'frame', tone: slide.tone, kicker: slide.kicker, title: slide.title, lines: slide.lines }
      if (slide.imageFileId && !slide.dirty) item.imageFileId = slide.imageFileId
      else if (slide.dataUrl) item.dataUrl = slide.dataUrl
      return item
    }
    if (slide.dirty) return { id: slide.id, kind: 'image', caption: slide.caption, dataUrl: slide.dataUrl }
    return { id: slide.id, kind: 'image', caption: slide.caption, fileId: slide.fileId }
  })
}
