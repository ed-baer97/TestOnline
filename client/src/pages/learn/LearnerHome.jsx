import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { KpiGrid, PageHeader, SearchBox } from '../../components/kit.jsx'
import { LearnFrame } from '../../components/layout/LearnFrame.jsx'
import { groupLessons } from '../../lib/lessons.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { useLearnerHome } from '../../state/learnerHome.js'
import LessonView from '../lessons/LessonView.jsx'

function LessonCard({ lesson, index }) {
  const { lang, t } = useI18n()
  const countLang = lesson.languages?.[lang] ? lang : (lesson.languages?.ru ? 'ru' : 'kk')
  const slides = countLang === 'kk' ? (lesson.slideCountKk ?? lesson.slideCount) : lesson.slideCount
  const questions = countLang === 'kk' ? (lesson.questionCountKk ?? lesson.questionCount) : lesson.questionCount
  const badges = [lesson.languages?.ru && 'Рус', lesson.languages?.kk && 'Қаз'].filter(Boolean).join(' · ')
  return (
    <Link className="lesson-card" to={`/learn/lessons/${lesson.id}`}>
      <div>
        <h2>{index + 1}. {pick(lang, lesson.title, lesson.titleKk)}</h2>
        <p className="muted">
          {lesson.format === 'video'
            ? t('Видео · {count} вопр.', { count: questions })
            : t('Презентация · {slides} сл. · {count} вопр.', { slides, count: questions })}
          {badges ? ` · ${badges}` : ''}
        </p>
      </div>
      <span className={lesson.best ? 'text-badge done-badge' : 'primary'}>
        {lesson.best ? t('{score} из {total}', { score: lesson.best.score, total: lesson.best.total }) : t('Открыть')}
      </span>
    </Link>
  )
}

export default function LearnerHome({ onLogout }) {
  const { lang, t } = useI18n()
  const { me, lessons, live, error } = useLearnerHome()
  const [statusFilter, setStatusFilter] = useState('all')
  const [query, setQuery] = useState('')

  const byLang = useMemo(
    () => (lessons || []).filter((lesson) => lesson.languages?.[lang]),
    [lessons, lang],
  )
  const hiddenByLang = Boolean(lessons?.length && byLang.length === 0)

  const stats = useMemo(() => {
    const total = byLang.length
    const completed = byLang.filter((lesson) => Boolean(lesson.best))
    const done = completed.length
    const todo = total - done
    const percents = completed
      .map((lesson) => (lesson.best?.total ? Math.round((lesson.best.score / lesson.best.total) * 100) : null))
      .filter((value) => value != null)
    const average = percents.length
      ? Math.round(percents.reduce((sum, value) => sum + value, 0) / percents.length)
      : null
    return { total, done, todo, average }
  }, [byLang])

  const visibleLessons = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return byLang.filter((lesson) => {
      if (statusFilter === 'todo' && lesson.best) return false
      if (statusFilter === 'done' && !lesson.best) return false
      if (!needle) return true
      const text = `${lesson.title || ''} ${lesson.titleKk || ''} ${lesson.section?.name || ''} ${lesson.section?.nameKk || ''}`.toLowerCase()
      return text.includes(needle)
    })
  }, [byLang, statusFilter, query])

  const blocks = groupLessons(visibleLessons, lang)

  const isEmployee = me?.role === 'employee'
  const subtitle = me
    ? (isEmployee
        ? [
            pick(lang, me.regionName || '', me.regionNameKk || ''),
            me.employeeGroupName ? pick(lang, me.employeeGroupName, me.employeeGroupNameKk || '') : t('Сотрудник'),
          ].filter(Boolean).join(' · ')
        : `${me.organizationName} · ${t(me.classLabel || me.className)}`)
    : ''

  return (
    <LearnFrame me={me} onLogout={onLogout}>
      {error && <p className="form-error">{t(error)}</p>}
      {!me && !error && <p className="muted">{t('Загрузка…')}</p>}
      {me && (
        <section className="stack">
          <PageHeader
            title={me.displayName}
            subtitle={subtitle}
          />

          {live.length > 0 && (
            <section className="live-quiz-banner">
              {live.map((quiz) => (
                <Link className="lesson-card live-quiz" key={quiz.code} to={`/play/${quiz.code}`}>
                  <div>
                    <h2>{quiz.title}</h2>
                    <p className="muted">{t('Активный квиз')}</p>
                  </div>
                  <span className="primary">{t('Подключиться')}</span>
                </Link>
              ))}
            </section>
          )}

          {lessons && byLang.length > 0 && (
            <>
              <KpiGrid items={[
                { label: 'Доступно уроков', value: stats.total },
                { label: 'Пройдено уроков', value: stats.done, hint: 'осталось: {count}', vars: { count: stats.todo } },
                { label: 'Средний результат', value: stats.average == null ? '—' : stats.average, percent: stats.average != null },
              ]} />

              <div className="toolbar-card">
                <div className="toolbar-row">
                  <div className="tone-row" role="group" aria-label={t('Фильтр уроков')}>
                    <button className={`ghost small ${statusFilter === 'all' ? 'on' : ''}`} type="button" onClick={() => setStatusFilter('all')}>
                      {t('Все')} ({stats.total})
                    </button>
                    <button className={`ghost small ${statusFilter === 'todo' ? 'on' : ''}`} type="button" onClick={() => setStatusFilter('todo')}>
                      {t('Осталось пройти')} ({stats.todo})
                    </button>
                    <button className={`ghost small ${statusFilter === 'done' ? 'on' : ''}`} type="button" onClick={() => setStatusFilter('done')}>
                      {t('Пройденные')} ({stats.done})
                    </button>
                  </div>
                  <SearchBox value={query} onChange={setQuery} placeholder="Поиск урока" />
                </div>
              </div>
            </>
          )}

          {lessons && visibleLessons.length === 0 && (
            <p className="muted">
              {t(hiddenByLang ? 'В этом языке пока нет уроков.' : byLang.length ? 'Ничего не найдено' : (isEmployee ? 'Для сотрудников пока нет уроков.' : 'Для вашего класса пока нет уроков.'))}
            </p>
          )}

          {blocks.length === 1 && !blocks[0].title ? (
            <div className="lesson-grid">
              {blocks[0].lessons.map((lesson, index) => (
                <LessonCard key={lesson.id} lesson={lesson} index={index} />
              ))}
            </div>
          ) : blocks.length > 0 && (
            <div className="accordion">
              {blocks.map((block) => {
                const done = block.lessons.filter((lesson) => lesson.best).length
                return (
                  <details key={block.key || 'loose'} open={blocks.length === 1 || Boolean(query || statusFilter !== 'all') || undefined}>
                    <summary>
                      <span className="summary-line">
                        <span>{block.title || t('Без раздела')}</span>
                        <span className="muted">{t('Пройдено: {done} из {total}', { done, total: block.lessons.length })}</span>
                      </span>
                    </summary>
                    <div className="lesson-grid">
                      {block.lessons.map((lesson, index) => (
                        <LessonCard key={lesson.id} lesson={lesson} index={index} />
                      ))}
                    </div>
                  </details>
                )
              })}
            </div>
          )}
        </section>
      )}
    </LearnFrame>
  )
}

export function LearnLesson({ onLogout }) {
  return (
    <LearnFrame onLogout={onLogout}>
      <LessonView backTo="/learn" />
    </LearnFrame>
  )
}
