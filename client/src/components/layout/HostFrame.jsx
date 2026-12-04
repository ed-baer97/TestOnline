import { useI18n } from '../../state/i18n.jsx'
import { PageHeader } from '../kit.jsx'
import { AppShell } from './AppShell.jsx'

export function HostFrame({
  onLogout,
  account,
  title,
  subtitle,
  crumbs,
  backTo,
  backLabel,
  extra,
  children,
}) {
  const { t } = useI18n()
  const navItems = [
    { to: '/host', label: t('Обзор'), end: true },
    { to: '/host/quizzes', label: t('Квизы') },
    { to: '/host/history', label: t('История') },
  ]

  return (
    <AppShell
      brandTo="/host"
      brandSubtitle={t('Ведущий')}
      primaryAction={{ to: '/host/quiz/new', label: `+ ${t('Новый квиз')}` }}
      navItems={navItems}
      userName={account || t('Ведущий')}
      userMeta={t('Ведущий')}
      onLogout={onLogout}
    >
      {(title || crumbs || backTo || extra) && (
        <PageHeader
          crumbs={crumbs}
          backTo={backTo}
          backLabel={backLabel}
          title={title}
          subtitle={subtitle}
          actions={extra}
        />
      )}
      {children}
    </AppShell>
  )
}
