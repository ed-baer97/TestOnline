import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { BANDS, groupLabels } from '../../lib/bands.js'
import { useMaterialList } from '../../state/admin/materials.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { blockGroupLabels, lessonSubtitle } from './materialHelpers.js'

function LessonRow({ lesson, index, total, prevId, nextId, sections, onMove, onReorder }) {
  const { lang, t } = useI18n()
  const subtitle = lessonSubtitle(lesson, lang, t)
  const groupsText = groupLabels(lesson.groups, t)
  return (
    <article className="lesson-card">
      <div>
        <h2>{index + 1}. {pick(lang, lesson.title, lesson.titleKk)}</h2>
        <p className="muted">{groupsText ? `${groupsText} · ${subtitle}` : subtitle}</p>
      </div>
      <div className="row-actions">
        <button className="ghost small" type="button" disabled={index === 0} onClick={() => onReorder(lesson.id, -1, prevId)}>{t('Выше')}</button>
        <button className="ghost small" type="button" disabled={index === total - 1} onClick={() => onReorder(lesson.id, 1, nextId)}>{t('Ниже')}</button>
        <select value={lesson.section?.id || ''} onChange={(event) => event.target.value && onMove(lesson.id, event.target.value)}>
          {!lesson.section && <option value="">{t('В раздел…')}</option>}
          {sections.map((section) => (
            <option key={section.id} value={section.id}>{pick(lang, section.name, section.nameKk)}</option>
          ))}
        </select>
        <Link className="primary" to={`/admin/materials/${lesson.id}/play`}>{t('Открыть')}</Link>
        <Link className="ghost" to={`/admin/materials/${lesson.id}`}>{t('Изменить')}</Link>
      </div>
    </article>
  )
}

function SectionLessons({ items, sections, onMove, onReorder }) {
  return items.map((lesson, index) => (
    <LessonRow
      key={lesson.id}
      lesson={lesson}
      index={index}
      total={items.length}
      prevId={items[index - 1]?.id}
      nextId={items[index + 1]?.id}
      sections={sections}
      onMove={onMove}
      onReorder={onReorder}
    />
  ))
}

export function MaterialList() {
  const { lang, t } = useI18n()
  const { lessons, sections, error, createSection, saveSection, removeSection, moveLesson, reorderLesson } = useMaterialList()
  const [creating, setCreating] = useState(false)
  const [editingSectionId, setEditingSectionId] = useState('')
  const [name, setName] = useState('')
  const [nameKk, setNameKk] = useState('')
  const [formError, setFormError] = useState('')
  const [drafts, setDrafts] = useState({})
  const [bandFilters, setBandFilters] = useState({})
  const [query, setQuery] = useState('')
  const [globalBand, setGlobalBand] = useState('')

  function draftOf(section) {
    return drafts[section.id] || { name: section.name || '', nameKk: section.nameKk || '' }
  }

  function patchDraft(section, patch) {
    setDrafts((current) => {
      const base = current[section.id] || { name: section.name || '', nameKk: section.nameKk || '' }
      return { ...current, [section.id]: { ...base, ...patch } }
    })
  }

  function setSectionBand(sectionId, bandId) {
    setBandFilters((current) => ({ ...current, [sectionId]: bandId }))
  }

  async function submitSection(event) {
    event.preventDefault()
    setFormError('')
    try {
      await createSection({ name, nameKk })
      setName('')
      setNameKk('')
      setCreating(false)
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function keepSection(section) {
    setFormError('')
    try {
      await saveSection(section.id, draftOf(section))
      setDrafts((current) => {
        const next = { ...current }
        delete next[section.id]
        return next
      })
      setEditingSectionId('')
    } catch (err) {
      setFormError(err.message)
    }
  }

  function dropSection(section) {
    const label = pick(lang, section.name, section.nameKk)
    if (!window.confirm(t('Удалить раздел «{name}»? Уроки останутся без раздела.', { name: label }))) return
    setFormError('')
    removeSection(section.id)
      .then(() => setEditingSectionId(''))
      .catch((err) => setFormError(err.message))
  }

  const byLang = lessons?.filter((lesson) => lesson.languages?.[lang])
  const needle = query.trim().toLowerCase()
  const visible = byLang?.filter((lesson) => {
    if (globalBand && !lesson.groups?.[globalBand]) return false
    if (!needle) return true
    const text = `${lesson.title || ''} ${lesson.titleKk || ''}`.toLowerCase()
    return text.includes(needle)
  })
  const hiddenByLang = Boolean(lessons?.length && byLang?.length === 0)
  const loose = visible?.filter((lesson) => !lesson.section) || []
  const editingSection = sections.find((item) => item.id === editingSectionId) || null

  return (
    <section className="stack">
      <PageHeader
        title={t('Материалы')}
        actions={(
          <>
            <button className="ghost" type="button" onClick={() => setCreating(true)}>{t('Новый раздел')}</button>
            <Link className="primary" to="/admin/materials/new">{t('+ Новый урок')}</Link>
          </>
        )}
      />
      {error && <p className="form-error">{t(error)}</p>}
      {formError && <p className="form-error">{t(formError)}</p>}
      {lessons && lessons.length > 0 && (
        <div className="toolbar-card">
          <div className="toolbar-row">
            <div className="tone-row" role="group" aria-label={t('Классы')}>
              <button className={`ghost small ${!globalBand ? 'on' : ''}`} type="button" onClick={() => setGlobalBand('')}>{t('Все')}</button>
              {BANDS.map((band) => (
                <button
                  key={band.id}
                  className={`ghost small ${globalBand === band.id ? 'on' : ''}`}
                  type="button"
                  onClick={() => setGlobalBand(band.id)}
                >
                  {t(band.label)}
                </button>
              ))}
            </div>
            <SearchBox value={query} onChange={setQuery} placeholder="Поиск урока" />
          </div>
        </div>
      )}
      {lessons === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {hiddenByLang && <p className="muted">{t('В этом языке пока нет уроков.')}</p>}
      {(sections.length > 0 || loose.length > 0) && (
        <div className="accordion">
          {sections.map((section) => {
            const inside = visible?.filter((lesson) => lesson.section?.id === section.id) || []
            if ((needle || globalBand) && inside.length === 0) return null
            const activeBand = bandFilters[section.id] || ''
            const filtered = activeBand ? inside.filter((lesson) => lesson.groups?.[activeBand]) : inside
            const groupsText = blockGroupLabels(inside, t)
            const newLessonUrl = activeBand
              ? `/admin/materials/new?section=${section.id}&band=${activeBand}`
              : `/admin/materials/new?section=${section.id}`
            return (
              <details key={section.id} open={Boolean(needle || globalBand) || sections.length === 1 || undefined}>
                <summary>
                  <span className="summary-line">
                    <span>{pick(lang, section.name, section.nameKk)}</span>
                    <span className="muted">
                      {t('Уроков: {count}', { count: inside.length })}
                      {groupsText ? ` · ${groupsText}` : ''}
                    </span>
                  </span>
                </summary>
                <div className="stack">
                  <div className="form-card-head">
                    <div className="tone-row" role="group" aria-label={t('Классы')}>
                      <button
                        className={`ghost small ${!activeBand ? 'on' : ''}`}
                        type="button"
                        onClick={() => setSectionBand(section.id, '')}
                      >
                        {t('Все ({count})', { count: inside.length })}
                      </button>
                      {BANDS.map((band) => {
                        const count = inside.filter((lesson) => lesson.groups?.[band.id]).length
                        return (
                          <button
                            key={band.id}
                            className={`ghost small ${activeBand === band.id ? 'on' : ''}`}
                            type="button"
                            onClick={() => setSectionBand(section.id, band.id)}
                          >
                            {t(band.label)} ({count})
                          </button>
                        )
                      })}
                    </div>
                    <div className="row-actions">
                      <button className="ghost small" type="button" onClick={() => setEditingSectionId(section.id)}>
                        {t('Настроить раздел')}
                      </button>
                      <Link className="primary" to={newLessonUrl}>{t('+ Урок')}</Link>
                    </div>
                  </div>
                  {activeBand && filtered.length === 0 ? (
                    <p className="muted">{t('В этой группе пока нет уроков.')}</p>
                  ) : (
                    <SectionLessons items={filtered} sections={sections} onMove={moveLesson} onReorder={reorderLesson} />
                  )}
                </div>
              </details>
            )
          })}
          {loose.length > 0 && (
            <details open={Boolean(needle || globalBand) || undefined}>
              <summary>
                <span className="summary-line">
                  <span>{t('Без раздела')}</span>
                  <span className="muted">{t('Уроков: {count}', { count: loose.length })}</span>
                </span>
              </summary>
              <div className="stack">
                <SectionLessons items={loose} sections={sections} onMove={moveLesson} onReorder={reorderLesson} />
              </div>
            </details>
          )}
        </div>
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title={t('Новый раздел')}>
        <form className="stack" onSubmit={submitSection}>
          <label>
            {t('Название, русский')}
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('Солнечная система')} />
          </label>
          <label>
            {t('Название, қазақша')}
            <input value={nameKk} onChange={(event) => setNameKk(event.target.value)} placeholder="Күн жүйесі" />
          </label>
          <button className="primary" type="submit">{t('Создать раздел')}</button>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(editingSection)}
        onClose={() => setEditingSectionId('')}
        title={editingSection ? pick(lang, editingSection.name, editingSection.nameKk) : t('Раздел')}
      >
        {editingSection && (() => {
          const draft = draftOf(editingSection)
          return (
            <div className="stack">
              <label>
                {t('Название, русский')}
                <input value={draft.name} onChange={(event) => patchDraft(editingSection, { name: event.target.value })} />
              </label>
              <label>
                {t('Название, қазақша')}
                <input value={draft.nameKk} onChange={(event) => patchDraft(editingSection, { nameKk: event.target.value })} />
              </label>
              <div className="row-actions">
                <button className="primary" type="button" onClick={() => keepSection(editingSection)}>{t('Сохранить раздел')}</button>
                <button className="ghost" type="button" onClick={() => dropSection(editingSection)}>{t('Удалить раздел')}</button>
              </div>
            </div>
          )
        })()}
      </Drawer>
    </section>
  )
}
