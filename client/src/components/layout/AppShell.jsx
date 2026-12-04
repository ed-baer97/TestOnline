import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useI18n } from '../../state/i18n.jsx'
import { Brand } from '../Brand.jsx'
import { EnvControls, TopbarSlot, TopbarSlots } from './topbar.jsx'

function SidebarNav({ navGroups, navItems, onNavigate }) {
  if (navGroups?.length) {
    return (
      <nav className="sidebar-nav">
        {navGroups.map((group) => (
          <div className="sidebar-group" key={group.label || group.items[0]?.to}>
            {group.label && <p className="sidebar-group-title">{group.label}</p>}
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                className="sidebar-link"
                to={item.to}
                end={item.end}
                onClick={onNavigate}
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    )
  }

  return (
    <nav className="sidebar-nav">
      {(navItems || []).map((item) => (
        <NavLink
          key={item.to}
          className="sidebar-link"
          to={item.to}
          end={item.end}
          onClick={onNavigate}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

export function AppShell({
  brandTo,
  brandSubtitle = '',
  primaryAction,
  navGroups,
  navItems,
  userName,
  userMeta,
  onLogout,
  children,
}) {
  const { t } = useI18n()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return undefined
    function onKey(event) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  function renderSidebarBody(onNavigate) {
    return (
      <>
        <div className="sidebar-head">
          <Brand to={brandTo} showName subtitle={brandSubtitle} />
          {onNavigate && (
            <button
              className="ghost small sidebar-close"
              type="button"
              aria-label={t('Закрыть')}
              onClick={onNavigate}
            >
              ✕
            </button>
          )}
        </div>
        {primaryAction && (
          <NavLink
            className="primary sidebar-cta"
            to={primaryAction.to}
            onClick={onNavigate}
          >
            {primaryAction.label}
          </NavLink>
        )}
        <SidebarNav navGroups={navGroups} navItems={navItems} onNavigate={onNavigate} />
        <div className="sidebar-footer">
          {(userName || userMeta) && (
            <div className="sidebar-user">
              {userName && <strong>{userName}</strong>}
              {userMeta && <span className="muted">{userMeta}</span>}
            </div>
          )}
          <EnvControls />
          {onLogout && (
            <button className="ghost sidebar-logout" type="button" onClick={onLogout}>
              {t('Выйти')}
            </button>
          )}
        </div>
      </>
    )
  }

  return (
    <TopbarSlots>
      <div className="app-shell">
        <aside className="app-sidebar" aria-label={t('Навигация')}>
          {renderSidebarBody(undefined)}
        </aside>

        <header className="mobile-topbar">
          <div className="mobile-topbar-left">
            <button
              className="ghost small mobile-menu-btn"
              type="button"
              aria-expanded={menuOpen}
              aria-label={t('Меню')}
              onClick={() => setMenuOpen((value) => !value)}
            >
              ☰ {t('Меню')}
            </button>
            <Brand to={brandTo} showName />
          </div>
          <EnvControls />
        </header>

        {menuOpen && (
          <>
            <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <aside className="mobile-nav-drawer" aria-label={t('Меню')}>
              {renderSidebarBody(() => setMenuOpen(false))}
            </aside>
          </>
        )}

        <main className="app-main">
          <div className="app-content">
            <TopbarSlot />
            {children}
          </div>
        </main>
      </div>
    </TopbarSlots>
  )
}
