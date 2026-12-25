import crypto from 'node:crypto'
import fs from 'node:fs'
import { assertRole } from '../../domain/access.js'
import { fail } from '../../domain/errors.js'
import {
  attemptState,
  isBlankQuestions,
  isBlankSlides,
  lessonFormat,
  normalizeFrame,
  normalizeQuestions,
  packAvailable,
  parseLessonList,
  presentQuestions,
  readDataUrl,
  readFormat,
  readLang,
  readLessonGroups,
} from '../../domain/lesson.js'
import { GROUP_KEYS, bandFromRow, emptyGroups, groupsFromRow, onlyGroup, readAudience, readBand, selectedGroupKeys } from '../../domain/structure.js'
import { cleanText, optionalLabel } from '../../domain/text.js'
import { ensureMediaDir } from '../../infrastructure/mediaStorage.js'
import * as lessonAttemptsRepo from '../../repositories/lessonAttempts.js'
import * as lessonFilesRepo from '../../repositories/lessonFiles.js'
import * as lessonsRepo from '../../repositories/lessons.js'
import { assertCanEditLesson, attemptLimit, canEditLesson, canSee, learnerBand, mustLesson, orgDetails } from './access.js'
import { attemptsOf, presentAttempt } from './attempts.js'
import { claimImportedFile, clearFileCache, dropFiles, dropLessonFiles, filePath, fileUrl, mediaPath, removeVideoFile, storeFile } from './files.js'
import { assertSectionCompatible, detachLesson, placeLesson, requireSection, sectionBrief, sectionBriefs } from './sections.js'

function summary(row, best, section = null, actor = null) {
  const slideCount = row.slide_count != null ? Number(row.slide_count) : parseLessonList(row.slides).length
  const slideCountKk = row.slide_count_kk != null ? Number(row.slide_count_kk) : parseLessonList(row.slides_kk).length
  const questionCount = row.question_count != null ? Number(row.question_count) : parseLessonList(row.questions).length
  const questionCountKk = row.question_count_kk != null ? Number(row.question_count_kk) : parseLessonList(row.questions_kk).length
  return {
    id: row.id,
    title: row.title || '',
    titleKk: row.title_kk || '',
    regionId: row.region_id || null,
    regionName: row.region_name || '',
    regionNameKk: row.region_name_kk || '',
    ...(row.audience === 'employees' ? { audience: 'employees' } : {}),
    editable: actor ? canEditLesson(actor, row) : false,
    format: lessonFormat(row),
    groups: groupsFromRow(row),
    section,
    slideCount,
    slideCountKk,
    questionCount,
    questionCountKk,
    hasVideo: Boolean(row.video_mime),
    hasVideoKk: Boolean(row.video_mime_kk),
    languages: {
      ru: questionCount > 0 && (lessonFormat(row) === 'video' ? Boolean(row.video_mime) : slideCount > 0),
      kk: questionCountKk > 0 && (lessonFormat(row) === 'video' ? Boolean(row.video_mime_kk) : slideCountKk > 0),
    },
    best: best ? { score: Number(best.score), total: Number(best.total) } : null,
  }
}

async function bestAttempts(userId) {
  const rows = await lessonAttemptsRepo.listUserAttempts(userId)
  const best = new Map()
  for (const row of rows) if (!best.has(row.lesson_id)) best.set(row.lesson_id, row)
  return best
}

export async function listLessons(actor, audienceInput = 'education') {
  assertRole(actor, 'super', 'regional', 'org', 'learner', 'employee')
  const audience = readAudience(audienceInput)
  const sections = await sectionBriefs()
  if (actor.role === 'employee') {
    const rows = await lessonsRepo.listEmployeeLessons(actor.regionId)
    const best = await bestAttempts(actor.id)
    return rows.map((row) => summary(row, best.get(row.id), sections.get(row.id) || null, actor))
  }
  if (actor.role === 'super') {
    const rows = await lessonsRepo.listAllLessons(audience)
    return rows.map((row) => summary(row, null, sections.get(row.id) || null, actor))
  }
  if (actor.role === 'regional') {
    const rows = await lessonsRepo.listLessonsForRegion(actor.regionId, audience)
    return rows.map((row) => summary(row, null, sections.get(row.id) || null, actor))
  }
  if (audience === 'employees') return []
  if (actor.role === 'org') {
    const org = await orgDetails(actor)
    const rows = await lessonsRepo.listLessonsForBands(org.bands, org.regionId)
    return rows.map((row) => summary(row, null, sections.get(row.id) || null, actor))
  }
  const org = await orgDetails(actor)
  const band = await learnerBand(actor)
  const rows = await lessonsRepo.listLessonsForBand(band, org.regionId)
  const best = await bestAttempts(actor.id)
  return rows.map((row) => summary(row, best.get(row.id), sections.get(row.id) || null, actor))
}

function slideFileId(slide) {
  if (slide.kind === 'image') return slide.fileId
  return slide.imageFileId
}

function presentSlides(slides) {
  return slides.map((slide) => {
    const fileId = slideFileId(slide)
    if (!fileId) return slide
    return { ...slide, imageUrl: fileUrl(fileId) }
  })
}

function videoInfo(row, chosen) {
  if (lessonFormat(row) !== 'video') return null
  if (chosen === 'kk') return row.video_mime_kk ? { name: row.video_name_kk || 'video', mime: row.video_mime_kk } : null
  return row.video_mime ? { name: row.video_name || 'video', mime: row.video_mime } : null
}

function packData(row, chosen, withKey) {
  const format = lessonFormat(row)
  const rawSlides = parseLessonList(chosen === 'kk' ? row.slides_kk : row.slides)
  const rawQuestions = parseLessonList(chosen === 'kk' ? row.questions_kk : row.questions)
  return {
    title: chosen === 'kk' ? (row.title_kk || '') : (row.title || ''),
    slides: format === 'video' ? [] : presentSlides(rawSlides),
    video: videoInfo(row, chosen),
    questions: presentQuestions(rawQuestions, withKey),
    available: packAvailable(row, chosen),
  }
}

export async function getLesson(actor, id, lang = 'ru') {
  assertRole(actor, 'super', 'regional', 'org', 'learner', 'employee')
  const row = await mustLesson(id)
  if (!(await canSee(actor, row))) fail('Урок не найден', 404)
  const chosen = readLang(lang)
  const editable = canEditLesson(actor, row)
  const pack = packData(row, chosen, editable)
  const displayTitle = chosen === 'kk' ? (row.title_kk || row.title || '') : (row.title || row.title_kk || '')
  let best = null
  let attempts = null
  if (actor.role === 'learner' || actor.role === 'employee') {
    const rows = await attemptsOf(id, actor.id)
    best = rows.reduce((top, item) => (!top || Number(item.score) > Number(top.score) ? item : top), null)
    const last = rows[rows.length - 1]
    const lastQuestions = last
      ? parseLessonList(readLang(last.lang) === 'kk' ? row.questions_kk : row.questions)
      : parseLessonList(chosen === 'kk' ? row.questions_kk : row.questions)
    attempts = { ...attemptState(rows, attemptLimit()), last: presentAttempt(last, lastQuestions) }
  }
  const lesson = {
    ...summary(row, best, await sectionBrief(id), actor),
    title: displayTitle,
    lang: chosen,
    available: pack.available,
    slides: pack.slides,
    video: pack.video,
    questions: pack.questions,
    attempts,
  }
  if (!editable) return lesson
  return {
    ...lesson,
    packs: {
      ru: packData(row, 'ru', true),
      kk: packData(row, 'kk', true),
    },
  }
}

async function normalizeSlides(slides, lessonId, owned, used, actor = null) {
  if (!Array.isArray(slides) || slides.length < 1 || slides.length > 20) {
    fail('Нужен хотя бы один слайд, максимум 20')
  }
  const result = []
  for (const [index, slide] of slides.entries()) {
    const label = `Слайд ${index + 1}`
    if (slide?.kind === 'frame') {
      const frame = normalizeFrame(slide)
      let fileId = slide?.imageFileId
      if (slide?.dataUrl) {
        const image = readDataUrl(slide.dataUrl)
        fileId = await storeFile(lessonId, image.mime, image.bytes)
      } else {
        fileId = await claimImportedFile(fileId, lessonId, owned, actor)
      }
      if (fileId) {
        frame.imageFileId = fileId
        used.add(fileId)
      }
      result.push(frame)
      continue
    }
    if (slide?.kind !== 'image') fail(`${label}: неизвестный вид слайда`)
    const caption = cleanText(slide?.caption)
    if (caption.length > 120) fail(`${label}: подпись длиннее 120 символов`)
    let fileId = slide?.fileId
    if (slide?.dataUrl) {
      const image = readDataUrl(slide.dataUrl)
      fileId = await storeFile(lessonId, image.mime, image.bytes)
    } else {
      fileId = await claimImportedFile(fileId, lessonId, owned, actor)
      if (!fileId) fail(`${label}: загрузите картинку`)
    }
    used.add(fileId)
    const id = typeof slide?.id === 'string' && slide.id ? slide.id : crypto.randomUUID()
    result.push({ id, kind: 'image', fileId, caption })
  }
  return result
}

async function saveLesson(id, input, seedKey, { actor = { role: 'super' }, regionId = null, currentRow = null, audience = 'education' } = {}) {
  const targetAudience = readAudience(currentRow?.audience || audience)
  const title = optionalLabel(input?.title, 200, 'Название урока')
  const titleKk = optionalLabel(input?.titleKk, 200, 'Название урока')
  if (!title && !titleKk) fail('Название урока: от 2 до 200 символов')
  const sectionId = typeof input?.sectionId === 'string' ? input.sectionId.trim() : ''
  let groups
  if (targetAudience === 'employees') {
    if (sectionId) {
      const section = await requireSection(sectionId)
      assertSectionCompatible(section, regionId, null, 'employees')
    }
    groups = emptyGroups()
  } else if (sectionId) {
    const section = await requireSection(sectionId)
    const existingBand = currentRow ? bandFromRow(currentRow) : null
    assertSectionCompatible(section, regionId, existingBand, 'education')
    groups = onlyGroup(readBand(section.band))
  } else {
    groups = input?.band ? onlyGroup(readBand(input.band)) : readLessonGroups(input)
  }
  const format = readFormat(input)
  const hasRuQ = !isBlankQuestions(input?.questions)
  const hasKkQ = !isBlankQuestions(input?.questionsKk)
  let slides = []
  let slidesKk = []
  let questions = []
  let questionsKk = []

  if (format === 'video') {
    if (!hasRuQ && !hasKkQ) fail('Нужен хотя бы один вопрос, максимум 20')
    questions = hasRuQ ? normalizeQuestions(input?.questions) : []
    questionsKk = hasKkQ ? normalizeQuestions(input?.questionsKk) : []
    await dropLessonFiles(id)
  } else {
    const hasRuS = !isBlankSlides(input?.slides)
    const hasKkS = !isBlankSlides(input?.slidesKk)
    const ruActive = hasRuS || hasRuQ
    const kkActive = hasKkS || hasKkQ
    if (!ruActive && !kkActive) fail('Нужен хотя бы один вопрос, максимум 20')
    const ownedRows = await lessonFilesRepo.listLessonFileIds(id)
    const owned = new Set(ownedRows.map((row) => row.id))
    const used = new Set()
    if (ruActive) {
      questions = normalizeQuestions(input?.questions)
      slides = await normalizeSlides(input?.slides, id, owned, used, actor)
    }
    if (kkActive) {
      questionsKk = normalizeQuestions(input?.questionsKk)
      slidesKk = await normalizeSlides(input?.slidesKk, id, owned, used, actor)
    }
    await dropFiles(ownedRows.map((row) => row.id).filter((fileId) => !used.has(fileId)))
    await removeVideoFile(id)
  }

  const now = new Date().toISOString()
  const existing = await lessonsRepo.lessonExists(id)
  if (!existing) {
    const sortOrder = await lessonsRepo.nextLessonSortOrder()
    await lessonsRepo.insertLesson({
      id,
      title,
      titleKk,
      seedKey: seedKey || null,
      regionId: regionId || null,
      audience: targetAudience,
      groups,
      format,
      slides,
      questions,
      slidesKk,
      questionsKk,
      sortOrder,
      createdAt: now,
      updatedAt: now,
    })
  } else {
    await lessonsRepo.updateLesson(id, {
      title,
      titleKk,
      groups,
      format,
      slides,
      questions,
      slidesKk,
      questionsKk,
      updatedAt: now,
    })
  }
  if (sectionId) await placeLesson(id, sectionId)
  else if (targetAudience === 'employees' && currentRow) await detachLesson(id)
  clearFileCache()
  return getLesson(actor, id)
}

function groupPlan(input, currentRow = null) {
  const keys = selectedGroupKeys(readLessonGroups(input))
  const currentKeys = currentRow ? GROUP_KEYS.filter((key) => currentRow[key]) : []
  const primary = currentKeys.find((key) => keys.includes(key)) || keys[0]
  return { primary, extraGroups: keys.filter((key) => key !== primary) }
}

function withExtraGroups(lesson, extraGroups) {
  return extraGroups.length ? { ...lesson, extraGroups } : lesson
}

async function copySlideFile(fileId, lessonId) {
  if (!fileId) return ''
  const meta = await lessonFilesRepo.findLessonFile(fileId)
  if (!meta) return ''
  let bytes
  try {
    bytes = await fs.promises.readFile(filePath(fileId))
  } catch (error) {
    if (error.code === 'ENOENT') return ''
    throw error
  }
  return storeFile(lessonId, meta.mime, bytes)
}

async function rewriteSlides(raw, lessonId) {
  const slides = []
  for (const slide of parseLessonList(raw)) {
    const copy = { ...slide }
    delete copy.imageUrl
    delete copy.dataUrl
    if (copy.fileId) copy.fileId = await copySlideFile(copy.fileId, lessonId)
    if (copy.imageFileId) copy.imageFileId = await copySlideFile(copy.imageFileId, lessonId)
    slides.push(copy)
  }
  return slides
}

async function copyVideoFile(fromId, toId, lang) {
  try {
    await fs.promises.copyFile(mediaPath(fromId, lang), mediaPath(toId, lang))
    return true
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
}

async function cloneLessonRecord(source, { regionId, audience = 'education', band, seedKey = null, targetSectionId = null }) {
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const targetAudience = readAudience(audience)
  await lessonsRepo.insertLesson({
    id,
    title: source.title,
    titleKk: source.title_kk || '',
    seedKey,
    regionId,
    audience: targetAudience,
    groups: targetAudience === 'employees' ? emptyGroups() : onlyGroup(band),
    format: lessonFormat(source),
    slides: await rewriteSlides(source.slides, id),
    questions: parseLessonList(source.questions),
    slidesKk: await rewriteSlides(source.slides_kk, id),
    questionsKk: parseLessonList(source.questions_kk),
    sortOrder: await lessonsRepo.nextLessonSortOrder(),
    createdAt: now,
    updatedAt: now,
  })
  if (source.video_mime && await copyVideoFile(source.id, id, 'ru')) {
    await lessonsRepo.setLessonVideo(id, 'ru', { mime: source.video_mime, name: source.video_name || 'video', updatedAt: now })
  }
  if (source.video_mime_kk && await copyVideoFile(source.id, id, 'kk')) {
    await lessonsRepo.setLessonVideo(id, 'kk', { mime: source.video_mime_kk, name: source.video_name_kk || 'video', updatedAt: now })
  }
  if (targetSectionId) await placeLesson(id, targetSectionId)
  return id
}

// Копия урока принадлежит одной группе: свои картинки и свой видеофайл.
export async function copyLessonForGroups(actor, sourceId, groupKeys, { seedPrefix = '' } = {}) {
  assertRole(actor, 'super', 'regional')
  const source = await mustLesson(sourceId)
  assertCanEditLesson(actor, source)
  const regionId = source.region_id || null
  const owned = GROUP_KEYS.filter((key) => source[key])
  const keys = []
  for (const key of Array.isArray(groupKeys) ? groupKeys : []) {
    if (!GROUP_KEYS.includes(key) || keys.includes(key)) continue
    if (owned.length === 1 && key === owned[0]) continue
    keys.push(key)
  }
  if (!keys.length) return []
  const section = await sectionBrief(sourceId)
  await ensureMediaDir()
  const created = []
  for (const key of keys) {
    const seedKey = seedPrefix ? `${seedPrefix}:${key}` : null
    if (seedKey) {
      const existing = await lessonsRepo.findSeededLesson(seedKey)
      if (existing) {
        created.push(await getLesson(actor, existing.id))
        continue
      }
    }
    const targetSectionId = section?.id && (!section.band || section.band === key) ? section.id : null
    const id = await cloneLessonRecord(source, { regionId, band: key, seedKey, targetSectionId })
    created.push(await getLesson(actor, id))
  }
  clearFileCache()
  return created
}

export async function copyLessonToSection(actor, sourceId, targetSectionId) {
  assertRole(actor, 'super', 'regional')
  const source = await mustLesson(sourceId)
  if (!(await canSee(actor, source))) fail('Урок не найден', 404)
  const audience = readAudience(source.audience)
  const section = await requireSection(targetSectionId)
  const regionId = actor.role === 'regional' ? actor.regionId : (section.regionId || null)
  assertSectionCompatible(section, regionId, null, audience)
  const targetBand = audience === 'employees' ? null : readBand(section.band)
  await ensureMediaDir()
  const id = await cloneLessonRecord(source, { regionId, audience, band: targetBand, targetSectionId: section.id })
  clearFileCache()
  return getLesson(actor, id)
}

// Старые уроки с несколькими группами разрезаются один раз: у каждой группы своя копия.
export async function splitSharedLessons() {
  const rows = await lessonsRepo.listMultiGroupLessonIds()
  for (const row of rows) {
    const keys = GROUP_KEYS.filter((key) => row[key])
    const [keep, ...rest] = keys
    if (!keep || !rest.length) continue
    await copyLessonForGroups({ role: 'super' }, row.id, rest, { seedPrefix: `split:${row.id}` })
    await lessonsRepo.setLessonGroups(row.id, onlyGroup(keep))
  }
  return rows.length
}

export async function createLesson(actor, input) {
  assertRole(actor, 'super', 'regional')
  const regionId = actor.role === 'regional' ? actor.regionId : null
  const audience = readAudience(input?.audience)
  if (audience === 'employees') {
    return saveLesson(crypto.randomUUID(), input, null, { actor, regionId, audience: 'employees' })
  }
  const hasSection = typeof input?.sectionId === 'string' && Boolean(input.sectionId.trim())
  if (hasSection) {
    return saveLesson(crypto.randomUUID(), input, null, { actor, regionId, audience: 'education' })
  }
  const { primary, extraGroups } = groupPlan(input)
  const lesson = await saveLesson(crypto.randomUUID(), { ...input, groups: onlyGroup(primary) }, null, { actor, regionId, audience: 'education' })
  return withExtraGroups(lesson, extraGroups)
}

export async function updateLesson(actor, id, input) {
  assertRole(actor, 'super', 'regional')
  const current = await mustLesson(id)
  assertCanEditLesson(actor, current)
  const audience = readAudience(current.audience)
  if (audience === 'employees') {
    return saveLesson(id, input, null, { actor, regionId: current.region_id || null, currentRow: current, audience: 'employees' })
  }
  const hasSection = typeof input?.sectionId === 'string' && Boolean(input.sectionId.trim())
  if (hasSection) {
    return saveLesson(id, input, null, { actor, regionId: current.region_id || null, currentRow: current, audience: 'education' })
  }
  const { primary, extraGroups } = groupPlan(input, current)
  const lesson = await saveLesson(id, { ...input, groups: onlyGroup(primary) }, null, { actor, regionId: current.region_id || null, currentRow: current, audience: 'education' })
  return withExtraGroups(lesson, extraGroups)
}

export async function deleteLesson(actor, id) {
  assertRole(actor, 'super', 'regional')
  const current = await mustLesson(id)
  assertCanEditLesson(actor, current)
  await removeVideoFile(id)
  await dropLessonFiles(id)
  await lessonAttemptsRepo.deleteLessonAttempts(id)
  await detachLesson(id)
  await lessonsRepo.deleteLesson(id)
  clearFileCache()
}
