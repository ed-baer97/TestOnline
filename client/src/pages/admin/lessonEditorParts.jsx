import { Slide } from '../../components/lesson/Slide.jsx'
import { useI18n } from '../../state/i18n.jsx'

const TONES = [
  { id: 'sun', label: 'Солнце' },
  { id: 'orbit', label: 'Орбита' },
  { id: 'planets', label: 'Планеты' },
  { id: 'earth', label: 'Земля' },
]

export function LessonVideoPane({
  contentLang,
  videoName,
  videoUrl,
  uploadProgress,
  uploadingLang,
  onPickVideo,
  onRemoveVideo,
}) {
  const { t } = useI18n()
  return (
    <section className="admin-form">
      <div className="form-card-head">
        <h2>{t('Видео')}</h2>
        <div className="row-actions">
          {videoName && (
            <button className="ghost" type="button" onClick={onRemoveVideo}>{t('Удалить ролик')}</button>
          )}
          <label className="primary file-button">
            {t(videoName ? 'Заменить ролик' : 'Загрузить ролик')}
            <input className="sr-only" type="file" accept="video/mp4,video/webm,video/quicktime,video/ogg" onChange={onPickVideo} />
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
  )
}

export function LessonSlidePane({
  slides,
  safeSlideIndex,
  currentSlide,
  previewSlide,
  onStepSlide,
  onRemoveSlide,
  onPatchSlide,
  onSelectSlide,
  onAddSlide,
}) {
  const { t } = useI18n()
  if (!currentSlide) return null
  return (
    <div className="slide-workbench">
      <article className="question-card slide-editor" key={currentSlide.id}>
        <header>
          <strong>{t('Слайд {n}', { n: safeSlideIndex + 1 })} / {slides.length}</strong>
          <div className="row-actions">
            <button className="ghost small" type="button" disabled={safeSlideIndex === 0} onClick={() => onStepSlide(currentSlide.id, -1)}>{t('Выше')}</button>
            <button className="ghost small" type="button" disabled={safeSlideIndex === slides.length - 1} onClick={() => onStepSlide(currentSlide.id, 1)}>{t('Ниже')}</button>
            <button className="ghost small" type="button" disabled={slides.length <= 1} onClick={() => onRemoveSlide(currentSlide.id)}>{t('Удалить')}</button>
          </div>
        </header>
        {currentSlide.kind === 'image' ? (
          <>
            {(currentSlide.dataUrl || currentSlide.imageUrl) && (
              <img src={currentSlide.dataUrl || currentSlide.imageUrl} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'contain', borderRadius: 16 }} />
            )}
            <label>
              {t('Подпись')}
              <input value={currentSlide.caption || ''} onChange={(event) => onPatchSlide(currentSlide.id, { caption: event.target.value })} />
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
                  onClick={() => onPatchSlide(currentSlide.id, { tone: tone.id })}
                >
                  {t(tone.label)}
                </button>
              ))}
            </div>
            <label>
              {t('Подпись')}
              <input value={currentSlide.kicker || ''} onChange={(event) => onPatchSlide(currentSlide.id, { kicker: event.target.value })} placeholder={t('Слайд 1')} />
            </label>
            <label>
              {t('Заголовок')}
              <input value={currentSlide.title} onChange={(event) => onPatchSlide(currentSlide.id, { title: event.target.value })} />
            </label>
            <label>
              {t('Текст, каждая строка отдельно')}
              <textarea
                rows={5}
                value={currentSlide.lines.join('\n')}
                onChange={(event) => onPatchSlide(currentSlide.id, { lines: event.target.value.split('\n') })}
              />
            </label>
          </>
        )}
        <div className="deck-bar">
          <button
            className="ghost small"
            type="button"
            disabled={safeSlideIndex === 0}
            onClick={() => onSelectSlide(Math.max(0, safeSlideIndex - 1))}
          >
            ← {t('Назад')}
          </button>
          <div className="row-actions">
            {safeSlideIndex < slides.length - 1 ? (
              <button
                className="ghost small"
                type="button"
                onClick={() => onSelectSlide(safeSlideIndex + 1)}
              >
                {t('Дальше')} →
              </button>
            ) : (
              <button className="ghost small" type="button" onClick={onAddSlide}>+ {t('Текстовый слайд')}</button>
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
  )
}

export function LessonQuestionPane({
  contentLang,
  questions,
  safeQuestionIndex,
  currentQuestion,
  onSetQuestions,
  onRemoveQuestion,
  onSelectQuestion,
  onAddQuestion,
}) {
  const { t } = useI18n()
  if (!currentQuestion) return null
  return (
    <article className="question-card" key={currentQuestion.id}>
      <header>
        <strong>{t('Вопрос {n}', { n: safeQuestionIndex + 1 })} / {questions.length}</strong>
        <button
          className="ghost small"
          type="button"
          disabled={questions.length <= 1}
          onClick={() => onRemoveQuestion(currentQuestion.id)}
        >
          {t('Удалить')}
        </button>
      </header>
      <label>
        {t('Текст')}
        <textarea
          rows={3}
          value={currentQuestion.text}
          onChange={(event) => onSetQuestions((current) => current.map((item) => (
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
              onChange={() => onSetQuestions((current) => current.map((item) => (
                item.id === currentQuestion.id ? { ...item, correctIndex: optionIndex } : item
              )))}
            />
            <input
              value={option.text}
              placeholder={t('Вариант {n}', { n: optionIndex + 1 })}
              onChange={(event) => onSetQuestions((current) => current.map((item) => {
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
          onClick={() => onSelectQuestion(Math.max(0, safeQuestionIndex - 1))}
        >
          ← {t('Назад')}
        </button>
        <div className="row-actions">
          {safeQuestionIndex < questions.length - 1 ? (
            <button
              className="ghost small"
              type="button"
              onClick={() => onSelectQuestion(safeQuestionIndex + 1)}
            >
              {t('Дальше')} →
            </button>
          ) : (
            <button className="ghost small" type="button" onClick={onAddQuestion}>+ {t('Добавить вопрос')}</button>
          )}
        </div>
      </div>
    </article>
  )
}
