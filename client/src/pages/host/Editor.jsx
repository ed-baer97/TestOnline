import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/kit.jsx'
import { HostFrame } from '../../components/layout/HostFrame.jsx'
import { COLOR_NAMES } from '../../components/shapes.jsx'
import { blankQuestion, useQuizEditor } from '../../state/host/quizzes.js'
import { useI18n } from '../../state/i18n.jsx'

export default function Editor({ onLogout, embedded = false, allowQuickStart = true, basePath = '/admin/quizzes', audience = 'education' }) {
  const { lang, t } = useI18n()
  const { id } = useParams()
  const navigate = useNavigate()
  const editorBase = embedded ? basePath : '/host/quiz'
  const listTo = embedded ? basePath : '/host/quizzes'
  const {
    title, setTitle, questions, setQuestions, error, saved, ready, editable, importing,
    updateQuestion, updateOption, move, save, loadExcel, saveAndStart,
  } = useQuizEditor(id, navigate, editorBase, audience)
  const [activeIndex, setActiveIndex] = useState(0)

  if (!ready && !error) {
    const loading = <p className="center muted">{t('Загрузка…')}</p>
    return embedded ? loading : <HostFrame onLogout={onLogout}>{loading}</HostFrame>
  }

  if (ready && !editable) {
    const readonly = (
      <section className="stack">
        <PageHeader backTo={listTo} backLabel="К квизам" title={title || t('Квиз')} />
        <p className="form-error">{t('Общий квиз платформы можно только просматривать и запускать.')}</p>
      </section>
    )
    return embedded ? readonly : <HostFrame onLogout={onLogout}>{readonly}</HostFrame>
  }

  const safeIndex = Math.min(activeIndex, Math.max(0, questions.length - 1))
  const question = questions[safeIndex] || null

  function addQuestion() {
    const nextIdx = questions.length
    setQuestions((current) => [...current, blankQuestion()])
    setActiveIndex(nextIdx)
  }

  function stepQuestion(index, direction) {
    const target = index + direction
    if (target < 0 || target >= questions.length) return
    move(index, direction)
    setActiveIndex(target)
  }

  function removeQuestion(questionId) {
    if (questions.length <= 1) return
    setQuestions((current) => current.filter((item) => item.id !== questionId))
    setActiveIndex((current) => Math.max(0, current - 1))
  }

  const content = (
    <section className="stack editor">
      <PageHeader
        crumbs={[
          { to: listTo, label: t('Квизы') },
          { label: title || t(!id || id === 'new' ? 'Новый квиз' : 'Квиз') },
        ]}
        backTo={listTo}
        backLabel="К квизам"
        title={t(!id || id === 'new' ? 'Новый квиз' : 'Редактор квиза')}
        actions={<Link className="ghost" to={listTo}>{t('К списку')}</Link>}
      />

      <div className="editor-sticky-bar">
        <div className="row-actions">
          <label className="excel file-button">
            {t(importing ? 'Читаем файл…' : 'Загрузить Excel')}
            <input
              className="sr-only"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => {
                setActiveIndex(0)
                loadExcel(event)
              }}
            />
          </label>
          <a className="ghost" href={`/api/template?lang=${lang}`}>{t('Скачать шаблон')}</a>
          {id && id !== 'new' && (
            <a className="ghost" href={`/api/quizzes/${id}/export?lang=${lang}`}>{t('Скачать Excel')}</a>
          )}
          {error && <span className="form-error">{t(error)}</span>}
          {saved && <span className="saved">{t(saved)}</span>}
        </div>
        <div className="row-actions">
          <button className="ghost" type="button" onClick={() => save()}>{t('Сохранить')}</button>
          {allowQuickStart && (
            <button className="primary" type="button" onClick={saveAndStart}>{t('Запустить')}</button>
          )}
        </div>
      </div>

      <div className="editor-split">
        <aside className="editor-outline">
          <label className="title-field">
            {t('Название квиза')}
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t('География, 7 класс')} />
          </label>

          <div className="outline-section">
            <div className="outline-head">
              <span>{t('Вопросы')}</span>
              <em>{questions.length}</em>
            </div>
            <div className="outline-list">
              {questions.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={`outline-item ${safeIndex === index ? 'active' : ''}`}
                  onClick={() => setActiveIndex(index)}
                >
                  <span>{index + 1}. {item.text || t('Вопрос {n}', { n: index + 1 })}</span>
                  <small className="muted">{item.timeLimit}s</small>
                </button>
              ))}
            </div>
            <div className="outline-actions">
              <button className="ghost small" type="button" onClick={addQuestion}>+ {t('Добавить вопрос')}</button>
            </div>
          </div>

          <p className="muted cell-code">
            {t('Каждая строка — вопрос. Первый столбец — текст, дальше варианты. Залейте правильный ответ любым цветом, кроме белого.')}
          </p>
        </aside>

        <div className="editor-workspace">
          {question && (
            <section className="card question-card" key={question.id}>
              <header>
                <h2>{t('Вопрос {n}', { n: safeIndex + 1 })} / {questions.length}</h2>
                <div className="row-actions">
                  <button className="ghost small" type="button" onClick={() => stepQuestion(safeIndex, -1)} disabled={safeIndex === 0}>{t('Выше')}</button>
                  <button className="ghost small" type="button" onClick={() => stepQuestion(safeIndex, 1)} disabled={safeIndex === questions.length - 1}>{t('Ниже')}</button>
                  <button className="ghost small" type="button" onClick={() => removeQuestion(question.id)} disabled={questions.length === 1}>{t('Удалить')}</button>
                </div>
              </header>
              <label>
                {t('Текст')}
                <textarea rows={3} value={question.text} maxLength={200} onChange={(event) => updateQuestion(safeIndex, { text: event.target.value })} />
              </label>
              <div className="stack">
                <span className="muted">{t('Секунд на ответ')}</span>
                <div className="tone-row">
                  {[10, 20, 30, 60].map((seconds) => (
                    <button
                      key={seconds}
                      type="button"
                      className={`ghost small ${question.timeLimit === seconds ? 'on' : ''}`}
                      onClick={() => updateQuestion(safeIndex, { timeLimit: seconds })}
                    >
                      {seconds}
                    </button>
                  ))}
                </div>
              </div>
              <div className="option-edit option-grid-2x2">
                {question.options.map((option, optionIndex) => (
                  <label key={optionIndex} className={`option-line ${COLOR_NAMES[optionIndex]}`}>
                    <input
                      type="radio"
                      name={`correct-${question.id}`}
                      checked={question.correctIndex === optionIndex}
                      onChange={() => updateQuestion(safeIndex, { correctIndex: optionIndex })}
                    />
                    <input
                      value={option.text}
                      placeholder={t('Вариант {n}', { n: optionIndex + 1 })}
                      onChange={(event) => updateOption(safeIndex, optionIndex, event.target.value)}
                    />
                  </label>
                ))}
              </div>
              <p className="muted">{t('Отметьте кружком правильный ответ. Пустые поля не попадут в игру.')}</p>
              <div className="deck-bar">
                <button
                  className="ghost small"
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={() => setActiveIndex(Math.max(0, safeIndex - 1))}
                >
                  ← {t('Назад')}
                </button>
                <div className="row-actions">
                  {safeIndex < questions.length - 1 ? (
                    <button
                      className="ghost small"
                      type="button"
                      onClick={() => setActiveIndex(safeIndex + 1)}
                    >
                      {t('Дальше')} →
                    </button>
                  ) : (
                    <button className="ghost small" type="button" onClick={addQuestion}>+ {t('Добавить вопрос')}</button>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </section>
  )

  if (embedded) return content
  return <HostFrame onLogout={onLogout}>{content}</HostFrame>
}
