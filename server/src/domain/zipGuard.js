import JSZip from 'jszip'
import { fail } from './errors.js'

export async function inspectZipBuffer(
  buffer,
  {
    maxEntries = 2000,
    maxUncompressedBytes = 100 * 1024 * 1024,
    invalidMessage = 'Не удалось прочитать архив',
  } = {},
) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) fail(invalidMessage)
  let zip
  try {
    zip = await JSZip.loadAsync(buffer)
  } catch {
    fail(invalidMessage)
  }
  const files = Object.values(zip.files)
  if (files.length > maxEntries) fail('Слишком много файлов в архиве', 400)
  let totalUncompressed = 0
  for (const entry of files) {
    const size = Number(entry._data?.uncompressedSize)
    if (Number.isFinite(size) && size > 0) {
      totalUncompressed += size
      if (totalUncompressed > maxUncompressedBytes) {
        fail('Распакованный размер файла превышает допустимый предел', 400)
      }
    }
  }
  return zip
}
