import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/kit.jsx'
import { Slide } from '../../components/lesson/Slide.jsx'
import { GroupChecks } from '../../components/admin/ui.jsx'
import { blankFrame, blankQuestion, useLessonEditor } from '../../state/admin/materials.js'
import { pick, useI18n } from '../../state/i18n.jsx'

const TONES = [
  { id: 'sun', label: 'Солнце' },
  { id: 'orbit', label: 'Орбита' },
  { id: 'planets', label: 'Планеты' },
  { id: 'earth', label: 'Земля' },
]

export function LessonEditor() {
  const { lang, t } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const {
    isNew, title, setTitle, titleKk, setTitleKk, contentLang, setContentLang, format, setFormat, sections, sectionId, setSectionId,
    groups, setGroups, slides, setSlides, videoName, videoUrl, saving, uploadProgress, uploadingLang, statuses, hasContent,
    questions, setQuestions, error, notice, ready, patchSlide, moveSlide, upload, importQuestionsExcel, pickVideo, removeVideo, clearVersion, save, remove,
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
