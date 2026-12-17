import crypto from 'node:crypto'
import { fail } from '../../domain/errors.js'
import { createTtlCache } from '../../infrastructure/lruCache.js'
import {
  ensureSlidesDir,
  isMediaId,
  removeMediaFile,
  slideFilePath,
  videoFileName,
  videoFilePath,
  writeMediaFile,
} from '../../infrastructure/mediaStorage.js'
import * as lessonFilesRepo from '../../repositories/lessonFiles.js'

const lessonFileCache = createTtlCache({ max: 5000, ttlMs: 30_000 })

export function invalidateFileCache(fileId) {
  if (fileId) lessonFileCache.delete(fileId)
}

export function clearFileCache() {
  lessonFileCache.clear()
}

export async function cachedLessonFileMeta(fileId) {
  let row = lessonFileCache.get(fileId)
  if (row) return row
  row = await lessonFilesRepo.findLessonFileWithGroups(fileId)
  if (row && !String(row.lesson_id).startsWith('import:')) lessonFileCache.set(fileId, row)
  return row || null
}

// Файлы слайдов и видео лежат на диске. Раньше картинки хранились в lesson_files.data_base64;
// при старте такие строки один раз переносятся на диск, колонка остаётся пустой.

export function filePath(fileId) {
  if (!isMediaId(fileId)) fail('Файл не найден', 404)
  return slideFilePath(fileId)
}

export function fileUrl(fileId) {
  return `/api/lessons/files/${fileId}`
}

export async function storeFile(lessonId, mime, bytes) {
  const id = crypto.randomUUID()
  await ensureSlidesDir()
  await writeMediaFile(filePath(id), bytes)
  await lessonFilesRepo.insertLessonFile({ id, lessonId, mime })
  return id
}

export async function dropFiles(ids) {
  for (const id of ids) {
    if (isMediaId(id)) await removeMediaFile(filePath(id))
    await lessonFilesRepo.deleteLessonFile(id)
    invalidateFileCache(id)
  }
}

export async function dropLessonFiles(lessonId) {
  const rows = await lessonFilesRepo.listLessonFileIds(lessonId)
  await dropFiles(rows.map((row) => row.id))
}

export async function migrateLessonFiles() {
  const rows = await lessonFilesRepo.listLegacyFileIds()
  if (!rows.length) return 0
  await ensureSlidesDir()
  let moved = 0
  for (const { id } of rows) {
    if (!isMediaId(id)) continue
    const row = await lessonFilesRepo.readLegacyFileData(id)
    if (!row?.data_base64) continue
    await writeMediaFile(filePath(id), Buffer.from(row.data_base64, 'base64'))
    await lessonFilesRepo.clearLegacyFileData(id)
    moved += 1
  }
  return moved
}

export async function claimImportedFile(fileId, lessonId, owned, actor = null) {
  if (typeof fileId !== 'string' || !fileId) return ''
  if (owned.has(fileId)) return fileId
  const row = await lessonFilesRepo.findLessonFileOwner(fileId)
  if (!row || !String(row.lesson_id).startsWith('import:')) return ''
  if (actor && actor.role !== 'super' && !String(row.lesson_id).startsWith(`import:${actor.id}:`)) return ''
  await lessonFilesRepo.moveLessonFile(fileId, lessonId)
  invalidateFileCache(fileId)
  owned.add(fileId)
  return fileId
}

export function mediaFileName(lessonId, lang = 'ru') {
  if (!isMediaId(lessonId)) fail('Урок не найден', 404)
  return videoFileName(lessonId, lang)
}

export function mediaPath(lessonId, lang = 'ru') {
  if (!isMediaId(lessonId)) fail('Урок не найден', 404)
  return videoFilePath(lessonId, lang)
}

export async function removeVideoFile(lessonId, lang = null) {
  if (lang === 'ru' || lang === 'kk') {
    await removeMediaFile(mediaPath(lessonId, lang))
    return
  }
  await removeMediaFile(mediaPath(lessonId, 'ru'))
  await removeMediaFile(mediaPath(lessonId, 'kk'))
}
