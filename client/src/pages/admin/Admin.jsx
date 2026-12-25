import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAdminProfile, useDashboard } from '../../state/admin/overview.js'
import { AdminFrame } from '../../components/layout/AdminFrame.jsx'
import { Classes } from './ClassesPanel.jsx'
import { EmployeesPanel } from './EmployeesPanel.jsx'
import { EmployeeStatsView } from './EmployeeStats.jsx'
import { HostsPanel } from './HostsPanel.jsx'
import { Learners } from './LearnersPanel.jsx'
import { LessonEditor } from './LessonEditor.jsx'
import { MaterialCatalog } from './MaterialCatalog.jsx'
import { MaterialList } from './MaterialList.jsx'
import { MaterialQuizEditor, MaterialQuizzes } from './MaterialQuizzes.jsx'
import { Organizations, OrgStaff } from './RegionalPanels.jsx'
import { QuizLaunch } from './QuizLaunch.jsx'
import { Regions, RegionalStaff } from './SuperPanels.jsx'
import { DashboardView } from '../../components/admin/ui.jsx'
import LessonView from '../lessons/LessonView.jsx'
import Stats from '../host/Stats.jsx'
import { PlatformStats } from './StatsPanel.jsx'
import { useI18n } from '../../state/i18n.jsx'

function navGroupsFor(role, t) {
  const item = (to, label, end = false) => ({ to, label: t(label), end })
  if (role === 'super') {
    return [
      {
        label: t('Аналитика'),
        items: [item('/admin', 'Обзор', true), item('/admin/stats', 'Статистика')],
      },
      {
        label: t('Обучение и игры'),
        items: [item('/admin/materials', 'Материалы'), item('/admin/quizzes', 'Квизы')],
      },
      {
        label: t('Структура и доступ'),
        items: [
          item('/admin/regions', 'Регионы и админы'),
          item('/admin/hosts', 'Ведущие'),
        ],
      },
    ]
  }
  if (role === 'regional') {
    return [
      {
        label: t('Аналитика'),
        items: [item('/admin', 'Обзор', true), item('/admin/stats', 'Статистика')],
      },
      {
        label: t('Обучение и игры'),
        items: [item('/admin/materials', 'Материалы'), item('/admin/quizzes', 'Квизы')],
      },
      {
        label: t('Обучение сотрудников'),
        items: [
          item('/admin/employees', 'Сотрудники', true),
          item('/admin/employees/materials', 'Уроки сотрудников'),
          item('/admin/employees/quizzes', 'Квизы сотрудников'),
          item('/admin/employees/stats', 'Статистика сотрудников'),
        ],
      },
      {
        label: t('Структура и доступ'),
        items: [
          item('/admin/organizations', 'Организации'),
          item('/admin/staff', 'Админы'),
          item('/admin/hosts', 'Ведущие'),
        ],
      },
    ]
  }
  return [
    {
      label: t('Аналитика'),
      items: [item('/admin', 'Обзор', true), item('/admin/stats', 'Статистика')],
    },
    {
      label: t('Обучение и игры'),
      items: [item('/admin/materials', 'Материалы'), item('/admin/quizzes', 'Квизы')],
    },
    {
      label: t('Структура и доступ'),
      items: [item('/admin/classes', 'Классы'), item('/admin/learners', 'Тестируемые')],
    },
  ]
}

function StaffRedirect() {
  const location = useLocation()
  const regionId = new URLSearchParams(location.search).get('regionId')
  return <Navigate to={regionId ? `/admin/regions/${regionId}` : '/admin/regions'} replace />
}

function Overview() {
  const { t } = useI18n()
  const { stats, error } = useDashboard()

  return (
    <section className="stack">
      <div className="section-head"><h1>{t('Обзор')}</h1></div>
      {error && <p className="form-error">{t(error)}</p>}
      <DashboardView stats={stats} />
    </section>
  )
}

export default function Admin({ onLogout }) {
  const { t } = useI18n()
  const { me, error } = useAdminProfile()

  if (error) return <p className="center form-error">{t(error)}</p>
  if (!me) return <p className="center muted">{t('Загрузка…')}</p>

  return (
    <AdminFrame me={me} onLogout={onLogout} navGroups={navGroupsFor(me.role, t)}>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="stats/*" element={<PlatformStats me={me} />} />
        {(me.role === 'super' || me.role === 'regional') && (
          <>
            <Route path="materials" element={<MaterialList me={me} />} />
            <Route path="materials/new" element={<LessonEditor me={me} />} />
            <Route path="materials/:id/play" element={<LessonView backTo="/admin/materials" preview />} />
            <Route path="materials/:id" element={<LessonEditor me={me} />} />
            <Route path="quizzes" element={<MaterialQuizzes canLaunch={me.role === 'regional'} allowPublic={false} />} />
            <Route path="quizzes/new" element={<MaterialQuizEditor allowQuickStart={false} />} />
            <Route path="quizzes/:id/stats/:resultId/:player" element={<Stats onLogout={onLogout} base="/admin/quizzes" listTo="/admin/quizzes" embedded />} />
            <Route path="quizzes/:id/stats/:resultId" element={<Stats onLogout={onLogout} base="/admin/quizzes" listTo="/admin/quizzes" embedded />} />
            <Route path="quizzes/:id/stats" element={<Stats onLogout={onLogout} base="/admin/quizzes" listTo="/admin/quizzes" embedded />} />
            <Route path="quizzes/:id" element={<MaterialQuizEditor allowQuickStart={false} />} />
            <Route path="hosts" element={<HostsPanel isSuper={me.role === 'super'} />} />
          </>
        )}
        {me.role === 'super' && (
          <>
            <Route path="regions" element={<Regions />} />
            <Route path="regions/:regionId" element={<RegionalStaff />} />
            <Route path="staff" element={<StaffRedirect />} />
          </>
        )}
        {me.role === 'regional' && (
          <>
            <Route path="organizations" element={<Organizations me={me} />} />
            <Route path="staff" element={<OrgStaff />} />
            <Route path="employees" element={<EmployeesPanel />} />
            <Route path="employees/materials" element={<MaterialList me={me} audience="employees" basePath="/admin/employees/materials" />} />
            <Route path="employees/materials/new" element={<LessonEditor me={me} audience="employees" basePath="/admin/employees/materials" />} />
            <Route path="employees/materials/:id/play" element={<LessonView backTo="/admin/employees/materials" preview />} />
            <Route path="employees/materials/:id" element={<LessonEditor me={me} audience="employees" basePath="/admin/employees/materials" />} />
            <Route path="employees/quizzes" element={<MaterialQuizzes canLaunch employeeLaunch allowPublic={false} audience="employees" basePath="/admin/employees/quizzes" />} />
            <Route path="employees/quizzes/new" element={<MaterialQuizEditor allowQuickStart={false} audience="employees" basePath="/admin/employees/quizzes" />} />
            <Route path="employees/quizzes/:id/stats/:resultId/:player" element={<Stats onLogout={onLogout} base="/admin/employees/quizzes" listTo="/admin/employees/quizzes" embedded />} />
            <Route path="employees/quizzes/:id/stats/:resultId" element={<Stats onLogout={onLogout} base="/admin/employees/quizzes" listTo="/admin/employees/quizzes" embedded />} />
            <Route path="employees/quizzes/:id/stats" element={<Stats onLogout={onLogout} base="/admin/employees/quizzes" listTo="/admin/employees/quizzes" embedded />} />
            <Route path="employees/quizzes/:id" element={<MaterialQuizEditor allowQuickStart={false} audience="employees" basePath="/admin/employees/quizzes" />} />
            <Route path="employees/stats/*" element={<EmployeeStatsView base="/admin/employees/stats" />} />
          </>
        )}
        {me.role === 'org' && (
          <>
            <Route path="materials" element={<MaterialCatalog />} />
            <Route path="materials/:id/play" element={<LessonView backTo="/admin/materials" preview />} />
            <Route path="classes" element={<Classes />} />
            <Route path="learners" element={<Learners />} />
            <Route path="quizzes" element={<QuizLaunch />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </AdminFrame>
  )
}
