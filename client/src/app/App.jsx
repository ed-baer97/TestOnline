import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import Home from '../pages/Home.jsx'
import Login from '../pages/Login.jsx'
import Play from '../pages/play/Play.jsx'
import { I18nProvider, useI18n } from '../state/i18n.jsx'
import { SessionProvider, signOut, useSessionActions } from '../state/session.js'
import { RequireAuth } from './RequireAuth.jsx'

const Admin = lazy(() => import('../pages/admin/Admin.jsx'))
const Dashboard = lazy(() => import('../pages/host/Dashboard.jsx'))
const Editor = lazy(() => import('../pages/host/Editor.jsx'))
const History = lazy(() => import('../pages/host/History.jsx'))
const HostRoom = lazy(() => import('../pages/host/HostRoom.jsx'))
const LearnerHome = lazy(() => import('../pages/learn/LearnerHome.jsx'))
const LearnLesson = lazy(() => import('../pages/learn/LearnerHome.jsx').then((m) => ({ default: m.LearnLesson })))
const Quizzes = lazy(() => import('../pages/host/Quizzes.jsx'))
const Register = lazy(() => import('../pages/Register.jsx'))
const Stats = lazy(() => import('../pages/host/Stats.jsx'))

function AppRoutes() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const session = useSessionActions()

  async function logout() {
    await signOut(session)
    navigate('/login')
  }

  return (
    <Suspense fallback={<p className="center muted">{t('Загрузка…')}</p>}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/host/login" element={<Navigate to="/login" replace />} />
        <Route path="/host/register" element={<Navigate to="/login" replace />} />
        <Route path="/admin/*" element={<RequireAuth roles={['super', 'regional', 'org']}><Admin onLogout={logout} /></RequireAuth>} />
        <Route path="/learn" element={<RequireAuth roles={['learner', 'employee']}><LearnerHome onLogout={logout} /></RequireAuth>} />
        <Route path="/learn/lessons/:id" element={<RequireAuth roles={['learner', 'employee']}><LearnLesson onLogout={logout} /></RequireAuth>} />
        <Route path="/host" element={<RequireAuth roles={['host']}><Dashboard onLogout={logout} /></RequireAuth>} />
        <Route path="/host/quizzes" element={<RequireAuth roles={['host']}><Quizzes onLogout={logout} /></RequireAuth>} />
        <Route path="/host/history" element={<RequireAuth roles={['host']}><History onLogout={logout} /></RequireAuth>} />
        <Route path="/host/quiz/:id/stats/:resultId/:player" element={<RequireAuth roles={['host']}><Stats onLogout={logout} /></RequireAuth>} />
        <Route path="/host/quiz/:id/stats/:resultId" element={<RequireAuth roles={['host']}><Stats onLogout={logout} /></RequireAuth>} />
        <Route path="/host/quiz/:id/stats" element={<RequireAuth roles={['host']}><Stats onLogout={logout} /></RequireAuth>} />
        <Route path="/host/quiz/:id" element={<RequireAuth roles={['host']}><Editor onLogout={logout} /></RequireAuth>} />
        <Route path="/host/room/:code" element={<HostRoom />} />
        <Route path="/play/:code" element={<Play />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <I18nProvider>
      <SessionProvider>
        <AppRoutes />
      </SessionProvider>
    </I18nProvider>
  )
}
