import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { BANDS } from '../../lib/bands.js'
import { groupLessons } from '../../lib/lessons.js'
import { useMaterialCatalog } from '../../state/admin/materials.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { lessonSubtitle } from './materialHelpers.js'

function CatalogCard({ lesson, index }) {
  const { lang, t } = useI18n()
  const subtitle = lessonSubtitle(lesson, lang, t)
  return (
    <Link className="lesson-card" to={`/admin/materials/${lesson.id}/play`}>
      <div>
        <h2>{index + 1}. {pick(lang, lesson.title, lesson.titleKk)}</h2>
        <p className="muted">{subtitle}</p>
      </div>
      <span className="primary">{t('Открыть')}</span>
    </Link>
  )
}

export function MaterialCatalog() {
  const { lang, t } = useI18n()
  const { lessons, error } = useMaterialCatalog()
  const [query, setQuery] = useState('')
  const [selectedBand, setSelectedBand] = useState('')

  const byLang = lessons?.filter((lesson) => lesson.languages?.[lang]) || []
  const availableBands = BANDS.filter((band) => byLang.some((lesson) => lesson.groups?.[band.id]))
  const activeBand = availableBands.some((band) => band.id === selectedBand)
    ? selectedBand
    : (availableBands[0]?.id || '')

  const needle = query.trim().toLowerCase()
  const visible = byLang.filter((lesson) => {
    if (activeBand && !lesson.groups?.[activeBand]) return false
    if (!needle) return true
    const text = `${lesson.title || ''} ${lesson.titleKk || ''} ${lesson.section?.name || ''} ${lesson.section?.nameKk || ''}`.toLowerCase()
    return text.includes(needle)
  })
  const hiddenByLang = Boolean(lessons?.length && byLang.length === 0)
  const blocks = groupLessons(visible, lang)

  return (
    <section className="stack">
      <PageHeader title={t('Материалы')} />
      {error && <p className="form-error">{t(error)}</p>}
      {lessons === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {lessons && byLang.length > 0 && (
        <div className="toolbar-card">
          <div className="toolbar-row">
            <div className="tone-row" role="group" aria-label={t('Возрастная группа')}>
              {availableBands.map((band) => {
                const count = byLang.filter((lesson) => lesson.groups?.[band.id]).length
                return (
                  <button
                    key={band.id}
                    className={`ghost small ${activeBand === band.id ? 'on' : ''}`}
                    type="button"
                    onClick={() => setSelectedBand(band.id)}
                  >
                    {t(band.label)} ({count})
                  </button>
                )
              })}
            </div>
            <SearchBox value={query} onChange={setQuery} placeholder="Поиск урока" />
          </div>
        </div>
      )}
      {lessons && visible.length === 0 && (
        <p className="muted">{t(hiddenByLang ? 'В этом языке пока нет уроков.' : byLang.length ? 'Ничего не найдено' : 'Нет уроков')}</p>
      )}
      {blocks.length === 1 && !blocks[0].title ? (
        <div className="lesson-grid">
          {blocks[0].lessons.map((lesson, index) => (
            <CatalogCard key={lesson.id} lesson={lesson} index={index} />
          ))}
        </div>
      ) : blocks.length > 0 && (
        <div className="accordion">
          {blocks.map((block) => (
            <details key={block.key || 'loose'} open={blocks.length === 1 || Boolean(needle) || undefined}>
              <summary>
                <span className="summary-line">
                  <span>{block.title || t('Без раздела')}</span>
                  <span className="muted">{t('Уроков: {count}', { count: block.lessons.length })}</span>
                </span>
              </summary>
              <div className="lesson-grid">
                {block.lessons.map((lesson, index) => (
                  <CatalogCard key={lesson.id} lesson={lesson} index={index} />
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  )
}
