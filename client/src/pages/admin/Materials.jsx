import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { Slide } from '../../components/lesson/Slide.jsx'
import { GroupChecks } from '../../components/admin/ui.jsx'
import { BANDS, groupLabels } from '../../lib/bands.js'
import { groupLessons } from '../../lib/lessons.js'
import { blankFrame, blankQuestion, useLessonEditor, useMaterialCatalog, useMaterialList } from '../../state/admin/materials.js'
import { useQuizList } from '../../state/host/quizzes.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import Editor from '../host/Editor.jsx'

const TONES = [
  { id: 'sun', label: 'Солнце' },
  { id: 'orbit', label: 'Орбита' },
  { id: 'planets', label: 'Планеты' },
  { id: 'earth', label: 'Земля' },
]

function lessonSubtitle(lesson, lang, t) {
  const countLang = lesson.languages?.[lang] ? lang : (lesson.languages?.ru ? 'ru' : 'kk')
  const slides = countLang === 'kk' ? (lesson.slideCountKk ?? lesson.slideCount) : lesson.slideCount
  const questions = countLang === 'kk' ? (lesson.questionCountKk ?? lesson.questionCount) : lesson.questionCount
  const badges = [lesson.languages?.ru && 'Рус', lesson.languages?.kk && 'Қаз'].filter(Boolean).join(' · ')
  const summary = lesson.format === 'video'
    ? t('Видео · {count} вопр.', { count: questions })
    : t('Презентация · {slides} сл. · {count} вопр.', { slides, count: questions })
  return badges ? `${summary} · ${badges}` : summary
}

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

function blockGroupLabels(items, t) {
  const combined = Object.fromEntries(BANDS.map((band) => [band.id, items.some((lesson) => lesson.groups?.[band.id])]))
  return groupLabels(combined, t)
}

function CatalogCard({ lesson, index }) {
  const { lang, t } = useI18n()
  const subtitle = lessonSubtitle(lesson, lang, t)
  const groupsText = groupLabels(lesson.groups, t)
  return (
    <Link className="lesson-card" to={`/admin/materials/${lesson.id}/play`}>
      <div>
        <h2>{index + 1}. {pick(lang, lesson.title, lesson.titleKk)}</h2>
        <p className="muted">
          {subtitle}
          {groupsText ? ` · ${groupsText}` : ''}
        </p>
      </div>
      <span className="primary">{t('Открыть')}</span>
    </Link>
  )
}

export function MaterialCatalog() {
  const { lang, t } = useI18n()
  const { lessons, error } = useMaterialCatalog()
  const [query, setQuery] = useState('')
  const [bandFilter, setBandFilter] = useState('')

  const byLang = lessons?.filter((lesson) => lesson.languages?.[lang]) || []
  const needle = query.trim().toLowerCase()
  const visible = byLang.filter((lesson) => {
    if (bandFilter && !lesson.groups?.[bandFilter]) return false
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
            <div className="tone-row" role="group" aria-label={t('Классы')}>
              <button className={`ghost small ${!bandFilter ? 'on' : ''}`} type="button" onClick={() => setBandFilter('')}>{t('Все')}</button>
              {BANDS.map((band) => (
                <button
                  key={band.id}
                  className={`ghost small ${bandFilter === band.id ? 'on' : ''}`}
                  type="button"
                  onClick={() => setBandFilter(band.id)}
                >
                  {t(band.label)}
                </button>
              ))}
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
          {blocks.map((block) => {
            const groupsText = blockGroupLabels(block.lessons, t)
            return (
              <details key={block.key || 'loose'} open={blocks.length === 1 || Boolean(needle || bandFilter) || undefined}>
                <summary>
                  <span className="summary-line">
                    <span>{block.title || t('Без раздела')}</span>
                    <span className="muted">
                      {t('Уроков: {count}', { count: block.lessons.length })}
                      {groupsText ? ` · ${groupsText}` : ''}
                    </span>
                  </span>
                </summary>
                <div className="lesson-grid">
                  {block.lessons.map((lesson, index) => (
                    <CatalogCard key={lesson.id} lesson={lesson} index={index} />
                  ))}
                </div>
              </details>
            )
          })}
        </div>
      )}
    </section>
  )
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

export function LessonEditor() {
  const { lang, t } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const {
    isNew, title, setTitle, titleKk, setTitleKk, contentLang, setContentLang, format, setFormat, sections, sectionId, setSectionId,
    groups, setGroups, slides, setSlides, videoName, videoUrl, saving, uploadProgress, uploadingLang, statuses, hasContent,
    questions, setQuestions, error, notice, ready, patchSlide, moveSlide, upload, pickVideo, removeVideo, clearVersion, save, remove,
  } = useLessonEditor(id, navigate, params.get('section') || '', params.get('band') || '')
  const [activePane, setActivePane] = useState('settings')
  const [slideIndex, setSlideIndex] = useState(0)
  const [questionIndex, setQuestionIndex] = useState(0)

  function confirmRemove() {
    if (window.confirm(t('Удалить урок «{name}»?', { name: pick(lang, title, titleKk) }))) remove()
  }

  if (!ready && !error) return <p className="muted">{t('Загрузка…')}</p>

  const effectivePane = format === 'video' && activePane === 'slide'
    ? 'video'
    : format === 'slides' && activePane === 'video'
      ? 'slide'
      : activePane

  const safeSlideIndex = Math.min(slideIndex, Math.max(0, slides.length - 1))
  const safeQuestionIndex = Math.min(questionIndex, Math.max(0, questions.length - 1))
  const currentSlide = slides[safeSlideIndex] || null
  const currentQuestion = questions[safeQuestionIndex] || null
  const lessonHeading = pick(lang, title, titleKk) || t(isNew ? 'Новый урок' : 'Урок')

  const previewSlide = currentSlide
    ? (currentSlide.kind === 'frame'
      ? {
          ...currentSlide,
          title: currentSlide.title || t('Заголовок'),
          lines: currentSlide.lines.filter((line) => line.trim()),
        }
      : currentSlide)
    : null

  function addSlide() {
    const nextIdx = slides.length
    setSlides((current) => [...current, blankFrame()])
    setSlideIndex(nextIdx)
    setActivePane('slide')
  }

  function addQuestion() {
    const nextIdx = questions.length
    setQuestions((current) => [...current, blankQuestion()])
    setQuestionIndex(nextIdx)
    setActivePane('question')
  }

  function stepSlide(slideId, direction) {
    const idx = slides.findIndex((item) => item.id === slideId)
    const nextIdx = idx + direction
    if (nextIdx < 0 || nextIdx >= slides.length) return
    moveSlide(slideId, direction)
    setSlideIndex(nextIdx)
  }

  function removeSlide(slideId) {
    if (slides.length <= 1) return
    setSlides((current) => current.filter((item) => item.id !== slideId))
    setSlideIndex((current) => Math.max(0, current - 1))
  }

  function removeQuestion(questionId) {
    if (questions.length <= 1) return
    setQuestions((current) => current.filter((item) => item.id !== questionId))
    setQuestionIndex((current) => Math.max(0, current - 1))
  }

  function statusLabel(code) {
    const st = statuses[code]
    if (st === 'ready') return t('Загружено')
    if (st === 'partial') return t('Не завершено')
    return t('Пусто')
  }

  return (
    <form className="stack" onSubmit={save}>
      <PageHeader
        crumbs={[
          { to: '/admin/materials', label: t('Материалы') },
          { label: lessonHeading },
        ]}
        backTo="/admin/materials"
        backLabel="К материалам"
        title={t(isNew ? 'Новый урок' : 'Редактор урока')}
      />

      <div className="editor-sticky-bar">
        <div className="row-actions">
          <div className="tone-row" role="group" aria-label={t('Язык версии')}>
            {[
              { code: 'ru', label: 'Рус' },
              { code: 'kk', label: 'Қаз' },
            ].map((item) => (
              <button
                key={item.code}
                className={`ghost small ${contentLang === item.code ? 'on' : ''}`}
                type="button"
                onClick={() => setContentLang(item.code)}
              >
                {item.label} · {statusLabel(item.code)}
              </button>
            ))}
          </div>
          {error && <span className="form-error">{t(error)}</span>}
          {notice && <span className="saved">{t(notice)}</span>}
        </div>
        <div className="row-actions">
          {!isNew && <Link className="ghost" to={`/admin/materials/${id}/play`}>{t('Предпросмотр')}</Link>}
          {!isNew && <button className="ghost" type="button" onClick={confirmRemove}>{t('Удалить')}</button>}
          <button className="primary" type="submit" disabled={saving}>{t(saving ? 'Сохранение…' : 'Сохранить урок')}</button>
        </div>
      </div>

      <div className="editor-split">
        <aside className="editor-outline">
          <button
            type="button"
            className={`outline-item ${effectivePane === 'settings' ? 'active' : ''}`}
            onClick={() => setActivePane('settings')}
          >
            <strong>{t('Общие настройки')}</strong>
            <span className="muted">{t(format === 'video' ? 'Видео' : 'Презентация')}</span>
          </button>

          <div className="outline-section">
            <div className="outline-head">
              <span>{t('Материал')}</span>
              {format === 'slides' && <em>{slides.length}</em>}
            </div>
            {format === 'video' ? (
              <button
                type="button"
                className={`outline-item ${effectivePane === 'video' ? 'active' : ''}`}
                onClick={() => setActivePane('video')}
              >
                <strong>{t('Видеоролик')}</strong>
                <span className="muted">{videoName || t('Не загружен')}</span>
              </button>
            ) : (
              <>
                <div className="outline-list">
                  {slides.map((slide, index) => (
                    <button
                      key={slide.id}
                      type="button"
                      className={`outline-item ${effectivePane === 'slide' && safeSlideIndex === index ? 'active' : ''}`}
                      onClick={() => { setSlideIndex(index); setActivePane('slide') }}
                    >
                      <span>{index + 1}. {slide.title || slide.caption || t('Слайд {n}', { n: index + 1 })}</span>
                    </button>
                  ))}
                </div>
                <div className="outline-actions">
                  <button className="ghost small" type="button" onClick={addSlide}>+ {t('Текстовый слайд')}</button>
                  <label className="ghost small file-button">
                    {t('Загрузить презентацию')}
                    <input
                      className="sr-only"
                      type="file"
                      accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      onChange={(event) => {
                        setSlideIndex(0)
                        setActivePane('slide')
                        upload(event)
                      }}
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <div className="outline-section">
            <div className="outline-head">
              <span>{t('Тест')}</span>
              <em>{questions.length}</em>
            </div>
            <div className="outline-list">
              {questions.map((question, index) => (
                <button
                  key={question.id}
                  type="button"
                  className={`outline-item ${effectivePane === 'question' && safeQuestionIndex === index ? 'active' : ''}`}
                  onClick={() => { setQuestionIndex(index); setActivePane('question') }}
                >
                  <span>{index + 1}. {question.text || t('Вопрос {n}', { n: index + 1 })}</span>
                </button>
              ))}
            </div>
            <div className="outline-actions">
              <button className="ghost small" type="button" onClick={addQuestion}>+ {t('Добавить вопрос')}</button>
            </div>
          </div>
        </aside>

        <div className="editor-workspace">
          {effectivePane === 'settings' && (
            <section className="admin-form">
              <div className="form-card-head">
                <h2>{t('Общие настройки')}</h2>
                {hasContent && (
                  <button className="ghost small" type="button" onClick={clearVersion}>{t('Очистить версию')}</button>
                )}
              </div>
              <div className="scope-grid">
                <label>
                  {t('Название, русский')}
                  <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('Солнечная система')} />
                </label>
                <label>
                  {t('Название, қазақша')}
                  <input value={titleKk} onChange={(event) => setTitleKk(event.target.value)} placeholder="Күн жүйесі" />
                </label>
              </div>
              <label>
                {t('Раздел')}
                <select value={sectionId} onChange={(event) => setSectionId(event.target.value)}>
                  <option value="">{t('Выберите раздел')}</option>
                  {sections.map((section) => (
                    <option key={section.id} value={section.id}>{pick(lang, section.name, section.nameKk)}</option>
                  ))}
                </select>
              </label>
              <div className="stack">
                <span className="muted">{t('Показывать классам')}</span>
                <GroupChecks groups={groups} onChange={setGroups} />
              </div>
              <div className="stack">
                <span className="muted">{t('Формат материала')}</span>
                <div className="tone-row">
                  <button className={`ghost ${format === 'video' ? 'on' : ''}`} type="button" onClick={() => setFormat('video')}>{t('Видео')}</button>
                  <button className={`ghost ${format === 'slides' ? 'on' : ''}`} type="button" onClick={() => setFormat('slides')}>{t('Презентация')}</button>
                </div>
              </div>
              <div className="row-actions">
                <button
                  className="primary"
                  type="button"
                  onClick={() => setActivePane(format === 'video' ? 'video' : 'slide')}
                >
                  {t('Перейти к материалу')} →
                </button>
              </div>
            </section>
          )}

          {effectivePane === 'video' && (
            <section className="admin-form">
              <div className="form-card-head">
                <h2>{t('Видео')}</h2>
                <div className="row-actions">
                  {videoName && (
                    <button className="ghost" type="button" onClick={removeVideo}>{t('Удалить ролик')}</button>
                  )}
                  <label className="primary file-button">
                    {t(videoName ? 'Заменить ролик' : 'Загрузить ролик')}
                    <input className="sr-only" type="file" accept="video/mp4,video/webm,video/quicktime,video/ogg" onChange={pickVideo} />
                  </label>
                </div>
              </div>
              {videoName && <p className="muted">{videoName}</p>}
              {uploadProgress != null && (
                <div className="upload-progress">
                  <p className="muted">
                    {t('Загрузка видео {percent}%', { percent: uploadProgress })}
                    {uploadingLang ? ` · ${t(uploadingLang === 'kk' ? 'Казахская версия' : 'Русская версия')}` : ''}
                  </p>
                  <div className="upload-track" role="progressbar" aria-valuenow={uploadProgress} aria-valuemin={0} aria-valuemax={100} aria-label={t('Загрузка видео')}>
                    <div style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}
              {videoUrl ? (
                <video key={`${contentLang}-${videoUrl}`} className="lesson-video" src={videoUrl} controls playsInline />
              ) : (
                <p className="muted">{t('Ролик ещё не загружен.')}</p>
              )}
            </section>
          )}

          {effectivePane === 'slide' && currentSlide && (
            <div className="slide-workbench">
              <article className="question-card slide-editor" key={currentSlide.id}>
                <header>
                  <strong>{t('Слайд {n}', { n: safeSlideIndex + 1 })} / {slides.length}</strong>
                  <div className="row-actions">
                    <button className="ghost small" type="button" disabled={safeSlideIndex === 0} onClick={() => stepSlide(currentSlide.id, -1)}>{t('Выше')}</button>
                    <button className="ghost small" type="button" disabled={safeSlideIndex === slides.length - 1} onClick={() => stepSlide(currentSlide.id, 1)}>{t('Ниже')}</button>
                    <button className="ghost small" type="button" disabled={slides.length <= 1} onClick={() => removeSlide(currentSlide.id)}>{t('Удалить')}</button>
                  </div>
                </header>
                {currentSlide.kind === 'image' ? (
                  <>
                    {(currentSlide.dataUrl || currentSlide.imageUrl) && (
                      <img src={currentSlide.dataUrl || currentSlide.imageUrl} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 16 }} />
                    )}
                    <label>
                      {t('Подпись')}
                      <input value={currentSlide.caption || ''} onChange={(event) => patchSlide(currentSlide.id, { caption: event.target.value })} />
                    </label>
                  </>
                ) : (
                  <>
                    <div className="tone-row">
                      {TONES.map((tone) => (
                        <button
                          key={tone.id}
                          className={`ghost small ${currentSlide.tone === tone.id ? 'on' : ''}`}
                          type="button"
                          onClick={() => patchSlide(currentSlide.id, { tone: tone.id })}
                        >
                          {t(tone.label)}
                        </button>
                      ))}
                    </div>
                    <label>
                      {t('Подпись')}
                      <input value={currentSlide.kicker || ''} onChange={(event) => patchSlide(currentSlide.id, { kicker: event.target.value })} placeholder={t('Слайд 1')} />
                    </label>
                    <label>
                      {t('Заголовок')}
                      <input value={currentSlide.title} onChange={(event) => patchSlide(currentSlide.id, { title: event.target.value })} />
                    </label>
                    <label>
                      {t('Текст, каждая строка отдельно')}
                      <textarea
                        rows={5}
                        value={currentSlide.lines.join('\n')}
                        onChange={(event) => patchSlide(currentSlide.id, { lines: event.target.value.split('\n') })}
                      />
                    </label>
                  </>
                )}
                <div className="deck-bar">
                  <button
                    className="ghost small"
                    type="button"
                    disabled={safeSlideIndex === 0}
                    onClick={() => setSlideIndex(Math.max(0, safeSlideIndex - 1))}
                  >
                    ← {t('Назад')}
                  </button>
                  <div className="row-actions">
                    {safeSlideIndex < slides.length - 1 ? (
                      <button
                        className="ghost small"
                        type="button"
                        onClick={() => setSlideIndex(safeSlideIndex + 1)}
                      >
                        {t('Дальше')} →
                      </button>
                    ) : (
                      <button className="ghost small" type="button" onClick={addSlide}>+ {t('Текстовый слайд')}</button>
                    )}
                  </div>
                </div>
              </article>

              {previewSlide && (
                <aside className="slide-live-preview">
                  <p className="muted">{t('Предпросмотр')}</p>
                  <Slide slide={previewSlide} />
                </aside>
              )}
            </div>
          )}

          {effectivePane === 'question' && currentQuestion && (
            <article className="question-card" key={currentQuestion.id}>
              <header>
                <strong>{t('Вопрос {n}', { n: safeQuestionIndex + 1 })} / {questions.length}</strong>
                <button
                  className="ghost small"
                  type="button"
                  disabled={questions.length <= 1}
                  onClick={() => removeQuestion(currentQuestion.id)}
                >
                  {t('Удалить')}
                </button>
              </header>
              <label>
                {t('Текст')}
                <textarea
                  rows={3}
                  value={currentQuestion.text}
                  onChange={(event) => setQuestions((current) => current.map((item) => (
                    item.id === currentQuestion.id ? { ...item, text: event.target.value } : item
                  )))}
                />
              </label>
              <div className="option-edit">
                {currentQuestion.options.map((option, optionIndex) => (
                  <label className="option-line" key={`${currentQuestion.id}-${optionIndex}`}>
                    <input
                      type="radio"
                      name={`correct-${contentLang}-${currentQuestion.id}`}
                      checked={currentQuestion.correctIndex === optionIndex}
                      onChange={() => setQuestions((current) => current.map((item) => (
                        item.id === currentQuestion.id ? { ...item, correctIndex: optionIndex } : item
                      )))}
                    />
                    <input
                      value={option.text}
                      placeholder={t('Вариант {n}', { n: optionIndex + 1 })}
                      onChange={(event) => setQuestions((current) => current.map((item) => {
                        if (item.id !== currentQuestion.id) return item
                        const options = item.options.map((choice, index) => (
                          index === optionIndex ? { text: event.target.value } : choice
                        ))
                        return { ...item, options }
                      }))}
                    />
                  </label>
                ))}
              </div>
              <div className="deck-bar">
                <button
                  className="ghost small"
                  type="button"
                  disabled={safeQuestionIndex === 0}
                  onClick={() => setQuestionIndex(Math.max(0, safeQuestionIndex - 1))}
                >
                  ← {t('Назад')}
                </button>
                <div className="row-actions">
                  {safeQuestionIndex < questions.length - 1 ? (
                    <button
                      className="ghost small"
                      type="button"
                      onClick={() => setQuestionIndex(safeQuestionIndex + 1)}
                    >
                      {t('Дальше')} →
                    </button>
                  ) : (
                    <button className="ghost small" type="button" onClick={addQuestion}>+ {t('Добавить вопрос')}</button>
                  )}
                </div>
              </div>
            </article>
          )}
        </div>
      </div>
    </form>
  )
}

export function MaterialQuizzes() {
  const { lang, t } = useI18n()
  const navigate = useNavigate()
  const { quizzes, hiddenByLang, orgs, error, start, remove } = useQuizList(navigate, { classLaunch: true })
  const [launchId, setLaunchId] = useState('')
  const [mode, setMode] = useState('public')
  const [orgId, setOrgId] = useState('')
  const [classId, setClassId] = useState('')
  const [query, setQuery] = useState('')

  const effectiveOrgId = orgs?.length === 1 ? orgs[0].id : orgId
  const classes = orgs?.find((org) => org.id === effectiveOrgId)?.classes || []

  const filteredQuizzes = useMemo(() => {
    if (!quizzes) return null
    const needle = query.trim().toLowerCase()
    if (!needle) return quizzes
    return quizzes.filter((quiz) => quiz.title.toLowerCase().includes(needle))
  }, [quizzes, query])

  function openLaunch(id) {
    setLaunchId((current) => (current === id ? '' : id))
    setMode('public')
    setOrgId(orgs?.length === 1 ? orgs[0].id : '')
    setClassId('')
  }

  function confirmRemove(quiz) {
    if (window.confirm(t('Удалить «{name}»?', { name: quiz.title }))) remove(quiz)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Квизы')}
        actions={<Link className="primary" to="/admin/quizzes/new">{t('+ Новый квиз')}</Link>}
      />
      {error && <p className="form-error">{t(error)}</p>}
      {quizzes === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {quizzes && quizzes.length > 4 && (
        <div className="toolbar-card">
          <div className="toolbar-row">
            <SearchBox value={query} onChange={setQuery} placeholder="Поиск квиза" />
          </div>
        </div>
      )}
      {filteredQuizzes?.length === 0 && (
        <p className="muted">{t(hiddenByLang ? 'В этом языке пока нет квизов.' : quizzes?.length ? 'Ничего не найдено' : 'Пока нет квизов. Создайте первый.')}</p>
      )}
      <div className="quiz-grid">
        {filteredQuizzes?.map((quiz) => (
          <article className="card quiz-card" key={quiz.id}>
            <div>
              <h2 title={quiz.title}>{quiz.title}</h2>
              <p className="muted">{t('{count} вопр.', { count: quiz.questionCount })} · {quiz.lang === 'kk' ? 'Қаз' : 'Рус'}</p>
            </div>
            <div className="top-actions">
              <button className="primary" type="button" onClick={() => openLaunch(quiz.id)}>{t('Запустить')}</button>
              <Link className="ghost small" to={`/admin/quizzes/${quiz.id}/stats`}>{t('Статистика')}</Link>
              <Link className="ghost small" to={`/admin/quizzes/${quiz.id}`}>{t('Править')}</Link>
              <button className="ghost small" type="button" onClick={() => confirmRemove(quiz)}>{t('Удалить')}</button>
            </div>
            {launchId === quiz.id && (
              <form
                className="launch-box"
                onSubmit={(event) => {
                  event.preventDefault()
                  start(
                    quiz.id,
                    mode === 'private'
                      ? { mode: 'private', organizationId: effectiveOrgId, classId }
                      : { mode: 'public' },
                  )
                }}
              >
                <div className="tone-row">
                  <button className={`ghost small ${mode === 'public' ? 'on' : ''}`} type="button" onClick={() => setMode('public')}>{t('Публичный')}</button>
                  <button className={`ghost small ${mode === 'private' ? 'on' : ''}`} type="button" onClick={() => setMode('private')}>{t('Приватный')}</button>
                </div>
                {mode === 'private' && (
                  <>
                    <label>
                      {t('Организация')}
                      <select
                        value={effectiveOrgId}
                        onChange={(event) => { setOrgId(event.target.value); setClassId('') }}
                        disabled={!orgs?.length}
                      >
                        <option value="">{t(orgs?.length ? 'Выберите организацию' : 'Нет организаций')}</option>
                        {(orgs || []).map((org) => (
                          <option key={org.id} value={org.id}>{pick(lang, org.name, org.nameKk)}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t('Класс')}
                      <select value={classId} onChange={(event) => setClassId(event.target.value)} disabled={!effectiveOrgId}>
                        <option value="">{t('Выберите класс')}</option>
                        {classes.map((item) => (
                          <option key={item.id} value={item.id}>{t(item.label)}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <button className="primary" type="submit" disabled={mode === 'private' && !classId}>{t('Запустить')}</button>
              </form>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}

export function MaterialQuizEditor() {
  return (
    <section className="stack">
      <Editor embedded />
    </section>
  )
}
