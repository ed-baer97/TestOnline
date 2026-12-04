import { BANDS, groupLabels } from '../../lib/bands.js'

export function lessonSubtitle(lesson, lang, t) {
  const countLang = lesson.languages?.[lang] ? lang : (lesson.languages?.ru ? 'ru' : 'kk')
  const slides = countLang === 'kk' ? (lesson.slideCountKk ?? lesson.slideCount) : lesson.slideCount
  const questions = countLang === 'kk' ? (lesson.questionCountKk ?? lesson.questionCount) : lesson.questionCount
  const badges = [lesson.languages?.ru && 'Рус', lesson.languages?.kk && 'Қаз'].filter(Boolean).join(' · ')
  const summary = lesson.format === 'video'
    ? t('Видео · {count} вопр.', { count: questions })
    : t('Презентация · {slides} сл. · {count} вопр.', { slides, count: questions })
  return badges ? `${summary} · ${badges}` : summary
}

export function blockGroupLabels(items, t) {
  const combined = Object.fromEntries(BANDS.map((band) => [band.id, items.some((lesson) => lesson.groups?.[band.id])]))
  return groupLabels(combined, t)
}
