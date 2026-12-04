import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SearchBox } from '../../components/kit.jsx'
import { HostFrame } from '../../components/layout/HostFrame.jsx'
import { useQuizList } from '../../state/host/quizzes.js'
import { useI18n } from '../../state/i18n.jsx'

export default function Quizzes({ onLogout }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { quizzes, hiddenByLang, account, error, start, remove } = useQuizList(navigate)
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    if (!quizzes) return null
    const needle = query.trim().toLowerCase()
    if (!needle) return quizzes
    return quizzes.filter((quiz) => quiz.title.toLowerCase().includes(needle))
  }, [quizzes, query])

  function confirmRemove(quiz) {
    if (window.confirm(t('Удалить «{name}»?', { name: quiz.title }))) remove(quiz)
  }

  return (
    <HostFrame
      onLogout={onLogout}
      account={account}
      title={t('Квизы')}
      extra={<Link className="primary" to="/host/quiz/new">{t('+ Новый квиз')}</Link>}
    >
      {error && <p className="form-error">{t(error)}</p>}
      {quizzes === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {quizzes && quizzes.length > 4 && (
        <div className="toolbar-card">
          <div className="toolbar-row">
            <SearchBox value={query} onChange={setQuery} placeholder="Поиск квиза" />
          </div>
        </div>
      )}
      {filtered?.length === 0 && (
        <p className="muted">{t(hiddenByLang ? 'В этом языке пока нет квизов.' : quizzes?.length ? 'Ничего не найдено' : 'Пока нет квизов. Создайте первый.')}</p>
      )}
      <div className="quiz-grid">
        {filtered?.map((quiz) => (
          <article className="card quiz-card" key={quiz.id}>
            <div>
              <h2 title={quiz.title}>{quiz.title}</h2>
              <p className="muted">{t('{count} вопр.', { count: quiz.questionCount })} · {quiz.lang === 'kk' ? 'Қаз' : 'Рус'}</p>
            </div>
            <div className="top-actions">
              <button className="primary" type="button" data-testid="start-quiz" onClick={() => start(quiz.id)}>{t('Запустить')}</button>
              <Link className="ghost small" to={`/host/quiz/${quiz.id}/stats`}>{t('Статистика')}</Link>
              <Link className="ghost small" to={`/host/quiz/${quiz.id}`}>{t('Править')}</Link>
              <button className="ghost small" type="button" onClick={() => confirmRemove(quiz)}>{t('Удалить')}</button>
            </div>
          </article>
        ))}
      </div>
    </HostFrame>
  )
}
