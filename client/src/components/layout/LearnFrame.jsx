import { useI18n } from '../../state/i18n.jsx'
import { useSession } from '../../state/session.js'
import { AppShell } from './AppShell.jsx'

export function LearnFrame({ me: givenMe, onLogout, children }) {
  const { t } = useI18n()
  const sessionMe = useSession()
  const me = givenMe ?? sessionMe
  const meta = me ? [me.organizationName, t(me.classLabel || me.className)].filter(Boolean).join(' · ') : t('Тестируемый')

  return (
    <AppShell
      brandTo="/learn"
      brandSubtitle={t('Тестируемый')}
      navItems={[
        { to: '/learn', label: t('Мои уроки'), end: true },
        { to: '/', label: t('На главную'), end: true },
      ]}
      userName={me?.displayName || t('Тестируемый')}
      userMeta={meta}
      onLogout={onLogout}
    >
      {children}
    </AppShell>
  )
}
