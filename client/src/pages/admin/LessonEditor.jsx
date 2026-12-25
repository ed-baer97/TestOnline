import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/kit.jsx'
import { BANDS } from '../../lib/bands.js'
import { blankFrame, blankQuestion, useLessonEditor } from '../../state/admin/materials.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { LessonQuestionPane, LessonSlidePane, LessonVideoPane } from './lessonEditorParts.jsx'

export function LessonEditor({ me = null, audience = 'education', basePath = '/admin/materials' }) {
  const isEmployees = audience === 'employees'
  const { lang, t } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const defaultRegionId = me?.role === 'regional' ? (me.regionId || null) : null
  const {
    isNew, title, setTitle, titleKk, setTitleKk, contentLang, setContentLang, format, setFormat, sections, sectionId, setSectionId,
    band, setBand, slides, setSlides, videoName, videoUrl, saving, uploadProgress, uploadingLang, statuses, hasContent,
    questions, setQuestions, error, notice, ready, editable, lessonRegionId, patchSlide, moveSlide, upload, importQuestionsExcel, pickVideo, removeVideo, clearVersion, save, remove,
  } = useLessonEditor(id, navigate, params.get('section') || '', params.get('band') || '', defaultRegionId, { audience, basePath })
  const [activePane, setActivePane] = useState('settings')
  const [slideIndex, setSlideIndex] = useState(0)
  const [questionIndex, setQuestionIndex] = useState(0)

  function confirmRemove() {
    if (window.confirm(t('Удалить урок «{name}»?', { name: pick(lang, title, titleKk) }))) remove()
  }

  const backPath = !isEmployees && band ? `${basePath}?band=${encodeURIComponent(band)}` : basePath

  if (!ready && !error) return <p className="muted">{t('Загрузка…')}</p>
  if (!isNew && ready && !editable) {
    return (
      <section className="stack">
        <PageHeader backTo={backPath} backLabel="К материалам" title={pick(lang, title, titleKk) || t('Урок')} />
        <p className="form-error">{t('Общий урок платформы можно только просматривать.')}</p>
        <div className="row-actions">
          <Link className="primary" to={`${basePath}/${id}/play`}>{t('Открыть')}</Link>
        </div>
      </section>
    )
  }

  const compatibleSections = sections.filter(
    (section) => (isEmployees || section.band === band) && (!section.regionId || (lessonRegionId && section.regionId === lessonRegionId)),
  )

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
          { to: backPath, label: t('Материалы') },
          { label: lessonHeading },
        ]}
        backTo={backPath}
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
          {!isNew && <Link className="ghost" to={`${basePath}/${id}/play`}>{t('Предпросмотр')}</Link>}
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
              <label className="ghost small file-button">
                {t('Загрузить Excel')}
                <input
                  className="sr-only"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(event) => {
                    setQuestionIndex(0)
                    setActivePane('question')
                    importQuestionsExcel(event)
                  }}
                />
              </label>
              <a className="ghost small" href={`/api/template?lang=${contentLang}`}>{t('Шаблон Excel')}</a>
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
              <div className="scope-grid">
                {!isEmployees && (
                  <label>
                    {t('Возрастная группа')}
                    <select value={band} disabled={!isNew} onChange={(event) => setBand(event.target.value)}>
                      {BANDS.map((item) => (
                        <option key={item.id} value={item.id}>{t(item.label)}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  {t('Раздел')}
                  <select value={sectionId} onChange={(event) => setSectionId(event.target.value)} disabled={!isEmployees && compatibleSections.length === 0}>
                    <option value="">{t(isEmployees ? 'Без раздела' : 'Выберите раздел')}</option>
                    {compatibleSections.map((section) => (
                      <option key={section.id} value={section.id}>{pick(lang, section.name, section.nameKk)}</option>
                    ))}
                  </select>
                </label>
              </div>
              {!isEmployees && compatibleSections.length === 0 && (
                <p className="muted">{t('Для этой возрастной группы ещё нет разделов. Создайте раздел на странице «Материалы».')}</p>
              )}
              {!isNew && !isEmployees && (
                <p className="muted">{t('Чтобы перенести материал в другую возрастную группу, скопируйте урок в списке материалов.')}</p>
              )}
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
            <LessonVideoPane
              contentLang={contentLang}
              videoName={videoName}
              videoUrl={videoUrl}
              uploadProgress={uploadProgress}
              uploadingLang={uploadingLang}
              onPickVideo={pickVideo}
              onRemoveVideo={removeVideo}
            />
          )}

          {effectivePane === 'slide' && (
            <LessonSlidePane
              slides={slides}
              safeSlideIndex={safeSlideIndex}
              currentSlide={currentSlide}
              previewSlide={previewSlide}
              onStepSlide={stepSlide}
              onRemoveSlide={removeSlide}
              onPatchSlide={patchSlide}
              onSelectSlide={setSlideIndex}
              onAddSlide={addSlide}
            />
          )}

          {effectivePane === 'question' && (
            <LessonQuestionPane
              contentLang={contentLang}
              questions={questions}
              safeQuestionIndex={safeQuestionIndex}
              currentQuestion={currentQuestion}
              onSetQuestions={setQuestions}
              onRemoveQuestion={removeQuestion}
              onSelectQuestion={setQuestionIndex}
              onAddQuestion={addQuestion}
            />
          )}
        </div>
      </div>
    </form>
  )
}
