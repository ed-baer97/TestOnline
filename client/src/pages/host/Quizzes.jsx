import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SearchBox } from '../../components/kit.jsx'
import { HostFrame } from '../../components/layout/HostFrame.jsx'
import { useQuizList } from '../../state/host/quizzes.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export default function Quizzes({ onLogout }) {
  const { lang, t } = useI18n()
  const navigate = useNavigate()
  const { quizzes, hiddenByLang, orgs, account, error, start, remove } = useQuizList(navigate, { classLaunch: true })
  const [launchId, setLaunchId] = useState('')
  const [mode, setMode] = useState('public')
  const [orgId, setOrgId] = useState('')
  const [classId, setClassId] = useState('')
  const [query, setQuery] = useState('')

  const effectiveOrgId = orgs?.length === 1 ? orgs[0].id : orgId
  const classes = orgs?.find((org) => org.id === effectiveOrgId)?.classes || []

  const filtered = useMemo(() => {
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
              <button className="primary" type="button" data-testid="start-quiz" onClick={() => openLaunch(quiz.id)}>{t('Запустить')}</button>
              <Link className="ghost small" to={`/host/quiz/${quiz.id}/stats`}>{t('Статистика')}</Link>
              <Link className="ghost small" to={`/host/quiz/${quiz.id}`}>{t('Править')}</Link>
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
                  orgs?.length ? (
                    <>
                      <label>
                        {t('Организация')}
                        <select
                          value={effectiveOrgId}
                          onChange={(event) => { setOrgId(event.target.value); setClassId('') }}
                        >
                          <option value="">{t('Выберите организацию')}</option>
                          {orgs.map((org) => (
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
                  ) : (
                    <p className="muted">{t('Нет организаций')}</p>
                  )
                )}
                <button className="primary" type="submit" disabled={mode === 'private' && !classId}>{t('Запустить')}</button>
              </form>
            )}
          </article>
        ))}
      </div>
    </HostFrame>
  )
}
