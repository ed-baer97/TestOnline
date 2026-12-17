import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { useQuizList } from '../../state/host/quizzes.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import Editor from '../host/Editor.jsx'

export function MaterialQuizzes({ canLaunch = true, allowPublic = false }) {
  const { lang, t } = useI18n()
  const navigate = useNavigate()
  const { quizzes, hiddenByLang, orgs, error, start, remove } = useQuizList(navigate, { classLaunch: canLaunch })
  const [launchId, setLaunchId] = useState('')
  const [mode, setMode] = useState(allowPublic ? 'public' : 'private')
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
    setMode(allowPublic ? 'public' : 'private')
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
        {filteredQuizzes?.map((quiz) => {
          const editable = quiz.editable !== false
          const scopeLabel = quiz.regionId ? pick(lang, quiz.regionName, quiz.regionNameKk) : t('Общий')
          return (
            <article className="card quiz-card" key={quiz.id}>
              <div>
                <h2 title={quiz.title}>{quiz.title}</h2>
                <p className="muted">
                  {t('{count} вопр.', { count: quiz.questionCount })} · {quiz.lang === 'kk' ? 'Қаз' : 'Рус'} · {scopeLabel}
                </p>
              </div>
              <div className="top-actions">
                {canLaunch && (
                  <button className="primary" type="button" onClick={() => openLaunch(quiz.id)}>{t('Запустить')}</button>
                )}
                <Link className="ghost small" to={`/admin/quizzes/${quiz.id}/stats`}>{t('Статистика')}</Link>
                {editable && <Link className="ghost small" to={`/admin/quizzes/${quiz.id}`}>{t('Править')}</Link>}
                {editable && <button className="ghost small" type="button" onClick={() => confirmRemove(quiz)}>{t('Удалить')}</button>}
              </div>
              {canLaunch && launchId === quiz.id && (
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
                  {allowPublic && (
                    <div className="tone-row">
                      <button className={`ghost small ${mode === 'public' ? 'on' : ''}`} type="button" onClick={() => setMode('public')}>{t('Публичный')}</button>
                      <button className={`ghost small ${mode === 'private' ? 'on' : ''}`} type="button" onClick={() => setMode('private')}>{t('Приватный')}</button>
                    </div>
                  )}
                  {(mode === 'private' || !allowPublic) && (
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
                  <button className="primary" type="submit" disabled={(mode === 'private' || !allowPublic) && !classId}>{t('Запустить')}</button>
                </form>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

export function MaterialQuizEditor({ allowQuickStart = true }) {
  return (
    <section className="stack">
      <Editor embedded allowQuickStart={allowQuickStart} />
    </section>
  )
}
