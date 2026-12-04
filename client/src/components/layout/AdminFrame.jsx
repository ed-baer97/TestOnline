import { roleLabel } from '../../lib/roles.js'
import { useI18n } from '../../state/i18n.jsx'
import { AppShell } from './AppShell.jsx'

export function AdminFrame({ me, onLogout, navGroups, tabs, children }) {
  const { t } = useI18n()
  const scope = me.regionName || me.organizationName || t('Вся платформа')
  return (
    <AppShell
      brandTo="/admin"
      brandSubtitle={t(roleLabel(me.role))}
      navGroups={navGroups}
      navItems={tabs}
      userName={me.displayName}
      userMeta={`${t(roleLabel(me.role))} · ${scope}`}
      onLogout={onLogout}
    >
      {children}
    </AppShell>
  )
}
