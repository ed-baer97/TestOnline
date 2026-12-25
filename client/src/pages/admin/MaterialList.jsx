import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { BANDS } from '../../lib/bands.js'
import { useMaterialList } from '../../state/admin/materials.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { lessonSubtitle } from './materialHelpers.js'

function LessonRow({ lesson, index, basePath, canMoveUp, canMoveDown, prevId, nextId, compatibleSections, onMove, onReorder, onCopy }) {
  const { lang, t } = useI18n()
  const subtitle = lessonSubtitle(lesson, lang, t)
  const scopeLabel = lesson.regionId ? pick(lang, lesson.regionName, lesson.regionNameKk) : t('Общий')
  const editable = lesson.editable !== false
  return (
    <article className="lesson-card">
      <div>
        <h2>{index + 1}. {pick(lang, lesson.title, lesson.titleKk)}</h2>
        <p className="muted">
          {scopeLabel}
          {subtitle ? ` · ${subtitle}` : ''}
        </p>
      </div>
      <div className="row-actions">
        {editable && (
          <>
            <button className="ghost small" type="button" disabled={!canMoveUp} onClick={() => onReorder(lesson.id, -1, prevId)}>{t('Выше')}</button>
            <button className="ghost small" type="button" disabled={!canMoveDown} onClick={() => onReorder(lesson.id, 1, nextId)}>{t('Ниже')}</button>
            {compatibleSections.length > 0 && (
              <select value={lesson.section?.id || ''} onChange={(event) => event.target.value && onMove(lesson.id, event.target.value)}>
                {!lesson.section && <option value="">{t('В раздел…')}</option>}
                {compatibleSections.map((section) => (
                  <option key={section.id} value={section.id}>{pick(lang, section.name, section.nameKk)}</option>
                ))}
              </select>
            )}
          </>
        )}
        <button className="ghost small" type="button" onClick={() => onCopy(lesson)}>{t('Копировать')}</button>
        <Link className="primary" to={`${basePath}/${lesson.id}/play`}>{t('Открыть')}</Link>
        {editable && <Link className="ghost" to={`${basePath}/${lesson.id}`}>{t('Изменить')}</Link>}
      </div>
    </article>
  )
}

function SectionLessons({ items, sections, band, isEmployees, basePath, onMove, onReorder, onCopy }) {
  const editableItems = items.filter((item) => item.editable !== false)
  const bandSections = isEmployees ? sections : sections.filter((section) => section.band === band)
  return items.map((lesson, index) => {
    const editIndex = editableItems.findIndex((item) => item.id === lesson.id)
    const canMoveUp = editIndex > 0
    const canMoveDown = editIndex >= 0 && editIndex < editableItems.length - 1
    const compatibleSections = bandSections.filter(
      (section) => !section.regionId || (lesson.regionId && section.regionId === lesson.regionId),
    )
    return (
      <LessonRow
        key={lesson.id}
        lesson={lesson}
        index={index}
        basePath={basePath}
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        prevId={canMoveUp ? editableItems[editIndex - 1].id : ''}
        nextId={canMoveDown ? editableItems[editIndex + 1].id : ''}
        compatibleSections={compatibleSections}
        onMove={onMove}
        onReorder={onReorder}
        onCopy={onCopy}
      />
    )
  })
}

export function MaterialList({ me = null, audience = 'education', basePath = '/admin/materials' }) {
  const isEmployees = audience === 'employees'
  const { lang, t } = useI18n()
  const [params, setParams] = useSearchParams()
  const {
    lessons,
    sections,
    error,
    createSection,
    saveSection,
    removeSection,
    reorderSection,
    copyLesson,
    moveLesson,
    reorderLesson,
  } = useMaterialList(audience)
  const [creating, setCreating] = useState(false)
  const [createBand, setCreateBand] = useState(BANDS[0].id)
  const [editingSectionId, setEditingSectionId] = useState('')
  const [copyingLesson, setCopyingLesson] = useState(null)
  const [copyBand, setCopyBand] = useState(BANDS[0].id)
  const [copySectionId, setCopySectionId] = useState('')
  const [name, setName] = useState('')
  const [nameKk, setNameKk] = useState('')
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [drafts, setDrafts] = useState({})
  const [query, setQuery] = useState('')

  const rawBand = params.get('band') || ''
  const activeBand = BANDS.some((band) => band.id === rawBand) ? rawBand : BANDS[0].id

  function selectBand(bandId) {
    setParams({ band: bandId }, { replace: true })
  }

  function draftOf(section) {
    return drafts[section.id] || { name: section.name || '', nameKk: section.nameKk || '', band: section.band || activeBand }
  }

  function patchDraft(section, patch) {
    setDrafts((current) => {
      const base = current[section.id] || { name: section.name || '', nameKk: section.nameKk || '', band: section.band || activeBand }
      return { ...current, [section.id]: { ...base, ...patch } }
    })
  }

  function openCreate() {
    setFormError('')
    setNotice('')
    setName('')
    setNameKk('')
    setCreateBand(activeBand)
    setCreating(true)
  }

  function sectionOptionLabel(section) {
    const title = pick(lang, section.name, section.nameKk)
    if (!section.regionId || me?.role === 'regional') return title
    const regionLabel = pick(lang, section.regionName, section.regionNameKk)
    return regionLabel ? `${title} (${regionLabel})` : title
  }

  function copyTargetsFor(bandId) {
    return sections.filter((section) => {
      if (!isEmployees && section.band !== bandId) return false
      if (me?.role === 'regional') return !section.regionId || section.regionId === me.regionId
      return true
    })
  }

  function openCopy(lesson) {
    setFormError('')
    setNotice('')
    const otherBand = BANDS.find((item) => item.id !== activeBand && copyTargetsFor(item.id).length > 0)?.id
    const defaultBand = otherBand || (copyTargetsFor(activeBand).length > 0 ? activeBand : BANDS[0].id)
    const targets = copyTargetsFor(defaultBand)
    const firstDifferent = targets.find((section) => section.id !== lesson.section?.id) || targets[0]
    setCopyingLesson(lesson)
    setCopyBand(defaultBand)
    setCopySectionId(firstDifferent?.id || '')
  }

  function changeCopyBand(nextBand) {
    setCopyBand(nextBand)
    const targets = copyTargetsFor(nextBand)
    const firstDifferent = targets.find((section) => section.id !== copyingLesson?.section?.id) || targets[0]
    setCopySectionId(firstDifferent?.id || '')
  }

  async function submitSection(event) {
    event.preventDefault()
    setFormError('')
    setNotice('')
    try {
      await createSection(isEmployees ? { name, nameKk, audience: 'employees' } : { name, nameKk, band: createBand })
      setName('')
      setNameKk('')
      setCreating(false)
      if (!isEmployees && createBand !== activeBand) selectBand(createBand)
    } catch (err) {
      setFormError(err.message)
    }
  }

  async function keepSection(section) {
    setFormError('')
    setNotice('')
    try {
      const draft = draftOf(section)
      await saveSection(section.id, draft)
      setDrafts((current) => {
        const next = { ...current }
        delete next[section.id]
        return next
      })
      setEditingSectionId('')
      if (!isEmployees && draft.band && draft.band !== activeBand) selectBand(draft.band)
    } catch (err) {
      setFormError(err.message)
    }
  }

  function dropSection(section) {
    const label = pick(lang, section.name, section.nameKk)
    if (!window.confirm(t('Удалить раздел «{name}»? Уроки останутся без раздела.', { name: label }))) return
    setFormError('')
    setNotice('')
    removeSection(section.id)
      .then(() => setEditingSectionId(''))
      .catch((err) => setFormError(err.message))
  }

  async function submitCopy(event) {
    event.preventDefault()
    if (!copyingLesson || !copySectionId) return
    setFormError('')
    setNotice('')
    try {
      await copyLesson(copyingLesson.id, copySectionId)
      setCopyingLesson(null)
      setNotice(t('Урок скопирован'))
    } catch (err) {
      setFormError(err.message)
    }
  }

  const byLang = lessons?.filter((lesson) => lesson.languages?.[lang])
  const needle = query.trim().toLowerCase()
  const hiddenByLang = Boolean(lessons?.length && byLang?.length === 0)
  const bandSections = isEmployees ? sections : sections.filter((section) => section.band === activeBand)
  const editableSections = bandSections.filter((section) => section.editable !== false)
  const loose = (byLang || []).filter((lesson) => {
    if (lesson.section) return false
    if (!isEmployees && !lesson.groups?.[activeBand]) return false
    if (!needle) return true
    return `${lesson.title || ''} ${lesson.titleKk || ''}`.toLowerCase().includes(needle)
  })
  const visibleSections = bandSections.filter((section) => {
    if (!needle) return true
    const sectionMatches = `${section.name || ''} ${section.nameKk || ''}`.toLowerCase().includes(needle)
    if (sectionMatches) return true
    return (byLang || []).some(
      (lesson) => lesson.section?.id === section.id && `${lesson.title || ''} ${lesson.titleKk || ''}`.toLowerCase().includes(needle),
    )
  })
  const editingSection = sections.find((item) => item.id === editingSectionId) || null
  const editingSectionTotalLessons = editingSection
    ? (lessons || []).filter((lesson) => lesson.section?.id === editingSection.id).length
    : 0
  const copyTargets = copyTargetsFor(copyBand)
  const activeBandLabel = isEmployees ? t('Сотрудники') : t(BANDS.find((band) => band.id === activeBand)?.label || '')
  const newLessonRootUrl = isEmployees ? `${basePath}/new` : `${basePath}/new?band=${encodeURIComponent(activeBand)}`

  return (
    <section className="stack">
      <PageHeader
        title={t(isEmployees ? 'Уроки сотрудников' : 'Материалы')}
        actions={(
          <>
            <button className="ghost" type="button" onClick={openCreate}>{t('Новый раздел')}</button>
            <Link className="primary" to={newLessonRootUrl}>{t('+ Новый урок')}</Link>
          </>
        )}
      />
      {error && <p className="form-error">{t(error)}</p>}
      {formError && <p className="form-error">{t(formError)}</p>}
      {notice && <p className="saved">{notice}</p>}

      <div className="toolbar-card">
        <div className="toolbar-row">
          {!isEmployees && (
            <div className="tone-row" role="group" aria-label={t('Возрастная группа')}>
              {BANDS.map((band) => {
                const count = byLang ? byLang.filter((lesson) => lesson.groups?.[band.id]).length : null
                return (
                  <button
                    key={band.id}
                    className={`ghost small ${activeBand === band.id ? 'on' : ''}`}
                    type="button"
                    onClick={() => selectBand(band.id)}
                  >
                    {count == null ? t(band.label) : `${t(band.label)} (${count})`}
                  </button>
                )
              })}
            </div>
          )}
          <SearchBox value={query} onChange={setQuery} placeholder="Поиск урока" />
        </div>
      </div>

      {lessons === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {hiddenByLang && <p className="muted">{t('В этом языке пока нет уроков.')}</p>}

      {lessons !== null && visibleSections.length === 0 && loose.length === 0 && (
        <p className="muted">
          {needle
            ? t('Ничего не найдено')
            : t(isEmployees ? 'Пока нет уроков для сотрудников.' : 'В группе «{band}» пока нет разделов.', { band: activeBandLabel })}
        </p>
      )}

      {(visibleSections.length > 0 || loose.length > 0) && (
        <div className="accordion">
          {visibleSections.map((section) => {
            const insideAll = (byLang || []).filter((lesson) => lesson.section?.id === section.id)
            const sectionMatches = needle && `${section.name || ''} ${section.nameKk || ''}`.toLowerCase().includes(needle)
            const inside = !needle || sectionMatches
              ? insideAll
              : insideAll.filter((lesson) => `${lesson.title || ''} ${lesson.titleKk || ''}`.toLowerCase().includes(needle))
            const editIndex = editableSections.findIndex((item) => item.id === section.id)
            const canMoveUp = editIndex > 0
            const canMoveDown = editIndex >= 0 && editIndex < editableSections.length - 1
            const prevSectionId = canMoveUp ? editableSections[editIndex - 1].id : ''
            const nextSectionId = canMoveDown ? editableSections[editIndex + 1].id : ''
            const scopeLabel = section.regionId ? pick(lang, section.regionName, section.regionNameKk) : t('Общий')
            const newLessonUrl = isEmployees
              ? `${basePath}/new?section=${encodeURIComponent(section.id)}`
              : `${basePath}/new?section=${encodeURIComponent(section.id)}&band=${encodeURIComponent(activeBand)}`
            return (
              <details key={section.id} open={Boolean(needle) || visibleSections.length === 1 || undefined}>
                <summary>
                  <span className="summary-line">
                    <span>{pick(lang, section.name, section.nameKk)}</span>
                    <span className="muted">
                      {scopeLabel} · {t('Уроков: {count}', { count: inside.length })}
                    </span>
                  </span>
                </summary>
                <div className="stack">
                  <div className="form-card-head">
                    <span className="muted">{activeBandLabel} · {scopeLabel}</span>
                    <div className="row-actions">
                      {section.editable !== false && (
                        <>
                          <button className="ghost small" type="button" disabled={!canMoveUp} onClick={() => reorderSection(section.id, -1, prevSectionId)}>{t('Выше')}</button>
                          <button className="ghost small" type="button" disabled={!canMoveDown} onClick={() => reorderSection(section.id, 1, nextSectionId)}>{t('Ниже')}</button>
                          <button className="ghost small" type="button" onClick={() => { setFormError(''); setEditingSectionId(section.id) }}>
                            {t('Настроить раздел')}
                          </button>
                        </>
                      )}
                      {(!section.regionId || (me?.role === 'regional' && section.regionId === me.regionId)) && (
                        <Link className="primary" to={newLessonUrl}>{t('+ Урок')}</Link>
                      )}
                    </div>
                  </div>
                  {inside.length === 0 ? (
                    <p className="muted">{t('Нет уроков')}</p>
                  ) : (
                    <SectionLessons
                      items={inside}
                      sections={sections}
                      band={activeBand}
                      isEmployees={isEmployees}
                      basePath={basePath}
                      onMove={moveLesson}
                      onReorder={reorderLesson}
                      onCopy={openCopy}
                    />
                  )}
                </div>
              </details>
            )
          })}
          {loose.length > 0 && (
            <details open={Boolean(needle) || visibleSections.length === 0 || undefined}>
              <summary>
                <span className="summary-line">
                  <span>{t('Без раздела')}</span>
                  <span className="muted">{t('Уроков: {count}', { count: loose.length })}</span>
                </span>
              </summary>
              <div className="stack">
                <SectionLessons
                  items={loose}
                  sections={sections}
                  band={activeBand}
                  isEmployees={isEmployees}
                  basePath={basePath}
                  onMove={moveLesson}
                  onReorder={reorderLesson}
                  onCopy={openCopy}
                />
              </div>
            </details>
          )}
        </div>
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title={t('Новый раздел')}>
        <form className="stack" onSubmit={submitSection}>
          {!isEmployees && (
            <label>
              {t('Возрастная группа')}
              <select value={createBand} onChange={(event) => setCreateBand(event.target.value)}>
                {BANDS.map((band) => (
                  <option key={band.id} value={band.id}>{t(band.label)}</option>
                ))}
              </select>
            </label>
          )}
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
          const hasAnyLessons = editingSectionTotalLessons > 0
          return (
            <div className="stack">
              {!isEmployees && (
                <>
                  <label>
                    {t('Возрастная группа')}
                    <select
                      value={draft.band}
                      disabled={hasAnyLessons}
                      onChange={(event) => patchDraft(editingSection, { band: event.target.value })}
                    >
                      {BANDS.map((band) => (
                        <option key={band.id} value={band.id}>{t(band.label)}</option>
                      ))}
                    </select>
                  </label>
                  {hasAnyLessons && (
                    <p className="muted">{t('Возрастную группу можно изменить только у пустого раздела.')}</p>
                  )}
                </>
              )}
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

      <Drawer
        open={Boolean(copyingLesson)}
        onClose={() => setCopyingLesson(null)}
        title={t('Копировать урок в раздел')}
      >
        {copyingLesson && (
          <form className="stack" onSubmit={submitCopy}>
            <p className="muted">{pick(lang, copyingLesson.title, copyingLesson.titleKk)}</p>
            {!isEmployees && (
              <label>
                {t('Возрастная группа')}
                <select value={copyBand} onChange={(event) => changeCopyBand(event.target.value)}>
                  {BANDS.map((band) => (
                    <option key={band.id} value={band.id}>{t(band.label)}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {t('Раздел')}
              <select value={copySectionId} onChange={(event) => setCopySectionId(event.target.value)} disabled={copyTargets.length === 0}>
                {copyTargets.length === 0 && <option value="">{t(isEmployees ? 'Нет разделов' : 'В этой возрастной группе пока нет разделов.')}</option>}
                {copyTargets.map((section) => (
                  <option key={section.id} value={section.id}>{sectionOptionLabel(section)}</option>
                ))}
              </select>
            </label>
            <button className="primary" type="submit" disabled={!copySectionId}>{t('Скопировать урок')}</button>
          </form>
        )}
      </Drawer>
    </section>
  )
}
