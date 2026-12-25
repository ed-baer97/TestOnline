import { Navigate, Route, Routes, useParams } from 'react-router-dom'
import { BarChart } from '../../components/charts.jsx'
import { Empty, KpiGrid, Rate, Segments, StatsSkeleton } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { MIN_PERSON_SAMPLE, formatDate, formatNumber } from '../../lib/format.js'
import { useEmployeeStats } from '../../state/admin/employees.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { MistakeTable, StatsHeader, rateColumn } from './statsParts.jsx'

const PARTS = ['groups', 'employees', 'lessons', 'quizzes']

export function EmployeeStatsView({ base = '/admin/employees/stats' }) {
  const { data, error, loading } = useEmployeeStats()
  return (
    <Routes>
      <Route index element={<EmployeeStatsBody part="groups" stats={data} error={error} loading={loading} base={base} />} />
      <Route path=":part" element={<EmployeeStatsPart stats={data} error={error} loading={loading} base={base} />} />
      <Route path="*" element={<Navigate to={base} replace />} />
    </Routes>
  )
}

function EmployeeStatsPart(props) {
  const { part } = useParams()
  if (!PARTS.includes(part)) return <Navigate to={props.base} replace />
  return <EmployeeStatsBody {...props} part={part} />
}

function EmployeeStatsBody({ part, stats, error, loading, base }) {
  const { lang, t } = useI18n()
  const title = stats ? `${t('Статистика сотрудников')} · ${pick(lang, stats.title, stats.titleKk)}` : t('Статистика сотрудников')
  return (
    <section className="stack stats-page">
      <StatsHeader crumbs={[{ label: t('Статистика сотрудников') }]} title={title} />
      {error && <p className="form-error">{t(error)}</p>}
      {loading && !stats && <StatsSkeleton />}
      {stats && (
        <>
          <KpiGrid items={[
            { label: 'Сотрудников', value: stats.totals.employees, hint: 'проходили тест: {count}', vars: { count: formatNumber(stats.totals.activeEmployees, lang) } },
            { label: 'Попыток', value: stats.totals.attempts, hint: 'тесты уроков' },
            { label: 'Доля верных', node: <Rate correct={stats.totals.correct} answered={stats.totals.answered} />, hint: 'тесты уроков' },
            { label: 'Запусков квизов', value: stats.totals.quizRuns, hint: 'участников: {count}', vars: { count: formatNumber(stats.totals.quizParticipants, lang) } },
            { label: 'Доля верных в квизах', node: <Rate correct={stats.totals.quizCorrect} answered={stats.totals.quizAnswered} />, hint: 'приватные запуски' },
          ]} />
          <Segments
            label="Разделы статистики"
            items={[
              { to: base, label: 'Отделы', count: stats.groups.length },
              { to: `${base}/employees`, label: 'Сотрудники', count: stats.employees.length },
              { to: `${base}/lessons`, label: 'Уроки', count: stats.lessons.length },
              { to: `${base}/quizzes`, label: 'Квизы', count: stats.quizzes.length },
            ]}
          />
          {part === 'groups' && <GroupsPart stats={stats} />}
          {part === 'employees' && <EmployeesPart stats={stats} />}
          {part === 'lessons' && <LessonsPart stats={stats} />}
          {part === 'quizzes' && <QuizzesPart stats={stats} />}
        </>
      )}
    </section>
  )
}

function GroupsPart({ stats }) {
  const { lang, t } = useI18n()
  if (!stats.groups.length) return <Empty text="Нет отделов" hint="Сотрудники и отделы добавляются в разделе «Сотрудники»." />
  const rows = stats.groups
  return (
    <>
      <div className="chart-grid">
        <BarChart
          caption={t('Доля верных по отделам')}
          order="value"
          percent
          items={rows.map((item) => ({ key: item.id, label: pick(lang, item.name, item.nameKk), value: item.rate, text: item.rate == null ? '—' : `${item.rate}%`, empty: item.rate == null, answered: item.answered }))}
        />
        <BarChart
          caption={t('Проходили тест, человек')}
          order="value"
          items={rows.map((item) => ({ key: item.id, label: pick(lang, item.name, item.nameKk), value: item.active }))}
        />
      </div>
      <DataTable
        caption="Отделы"
        columns={[
          { key: 'name', label: 'Отдел', value: (row) => pick(lang, row.name, row.nameKk), render: (row) => <span className="cell-name">{pick(lang, row.name, row.nameKk)}</span> },
          { key: 'employees', label: 'Сотрудников', num: true },
          { key: 'active', label: 'Проходили тест', num: true },
          { key: 'attempts', label: 'Попыток', num: true },
          rateColumn(),
        ]}
        rows={rows}
        defaultSort={{ key: 'name', dir: 'asc' }}
        exportName="employee-groups"
        empty="Нет отделов"
      />
    </>
  )
}

function EmployeesPart({ stats }) {
  const { lang, t } = useI18n()
  const rows = stats.employees
  if (!rows.length) return <Empty text="Пока пусто." hint="Сотрудники и отделы добавляются в разделе «Сотрудники»." />
  return (
    <DataTable
      caption="Сотрудники"
      columns={[
        { key: 'name', label: 'Имя', render: (row) => <span className="cell-name">{row.name}</span> },
        { key: 'login', label: 'Логин', render: (row) => <code className="cell-code">{row.login}</code> },
        { key: 'groupName', label: 'Отдел', value: (row) => (row.groupName ? pick(lang, row.groupName, row.groupNameKk) : t('Без отдела')) },
        { key: 'attempts', label: 'Попыток', num: true },
        { key: 'correct', label: 'Верных ответов', num: true },
        rateColumn('Доля верных', MIN_PERSON_SAMPLE),
        {
          key: 'lastAt',
          label: 'Последняя попытка',
          value: (row) => row.lastAt || null,
          render: (row) => (row.lastAt ? formatDate(row.lastAt, true, lang) : <span className="muted">{t('не проходил')}</span>),
          exportValue: (row) => row.lastAt || '',
        },
      ]}
      rows={rows}
      defaultSort={{ key: 'name', dir: 'asc' }}
      search={(row) => `${row.name} ${row.login} ${row.groupName}`}
      searchPlaceholder="Имя или логин"
      exportName="employees"
      empty="Пока пусто."
    />
  )
}

function LessonsPart({ stats }) {
  const { lang, t } = useI18n()
  const rows = stats.lessons
  const mistakes = (stats.mistakes || []).filter((item) => item.kind === 'Урок')
  if (!rows.length) return <Empty text="Нет уроков" hint="Уроки сотрудников создаются в разделе «Уроки сотрудников»." />
  return (
    <>
      <div className="chart-grid">
        <BarChart
          caption={t('Доля верных по урокам')}
          order="value"
          percent
          items={rows.map((item) => ({ key: item.id, label: pick(lang, item.title, item.titleKk), value: item.rate, text: item.rate == null ? '—' : `${item.rate}%`, empty: item.rate == null, answered: item.answered }))}
        />
        <BarChart
          caption={t('Прошли тест, человек')}
          order="value"
          items={rows.map((item) => ({ key: item.id, label: pick(lang, item.title, item.titleKk), value: item.learners }))}
        />
      </div>
      <DataTable
        caption="Уроки"
        columns={[
          { key: 'title', label: 'Урок', value: (row) => pick(lang, row.title, row.titleKk), render: (row) => <span className="cell-name">{pick(lang, row.title, row.titleKk)}</span> },
          { key: 'format', label: 'Формат' },
          { key: 'attempts', label: 'Попыток', num: true },
          { key: 'learners', label: 'Прошли', num: true },
          rateColumn(),
        ]}
        rows={rows}
        defaultSort={{ key: 'attempts', dir: 'desc' }}
        exportName="employee-lessons"
        empty="Нет уроков"
      />
      <MistakeTable items={mistakes} />
    </>
  )
}

function QuizzesPart({ stats }) {
  const { lang, t } = useI18n()
  const rows = stats.quizzes
  const mistakes = (stats.mistakes || []).filter((item) => item.kind === 'Квиз')
  if (!rows.length) return <Empty text="Нет квизов" hint="Здесь появятся приватные запуски квизов для сотрудников." />
  return (
    <>
      <div className="chart-grid">
        <BarChart
          caption={t('Доля верных по квизам')}
          order="value"
          percent
          items={rows.map((item) => ({ key: item.id, label: item.title, value: item.rate, text: item.rate == null ? '—' : `${item.rate}%`, empty: item.rate == null, answered: item.answered }))}
        />
        <BarChart
          caption={t('Участники по квизам')}
          order="value"
          items={rows.map((item) => ({ key: item.id, label: item.title, value: item.participants }))}
        />
      </div>
      <DataTable
        caption="Квизы"
        columns={[
          { key: 'title', label: 'Квиз', render: (row) => <span className="cell-name">{row.title}</span> },
          { key: 'runs', label: 'Запусков', num: true },
          { key: 'participants', label: 'Участников', num: true },
          rateColumn(),
          { key: 'lastAt', label: 'Последний запуск', value: (row) => row.lastAt || null, render: (row) => formatDate(row.lastAt, true, lang), exportValue: (row) => row.lastAt || '' },
        ]}
        rows={rows}
        defaultSort={{ key: 'lastAt', dir: 'desc' }}
        exportName="employee-quizzes"
        empty="Нет квизов"
      />
      <MistakeTable items={mistakes} />
    </>
  )
}
