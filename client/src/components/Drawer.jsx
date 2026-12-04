import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../state/i18n.jsx'

export function Drawer({ open, onClose, title, subtitle, width = 520, children }) {
  const { t } = useI18n()

  useEffect(() => {
    if (!open) return undefined
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function onKey(event) {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="drawer-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose?.() }}>
      <aside className="drawer-panel" role="dialog" aria-modal="true" style={{ width: `min(${width}px, 100vw)` }}>
        <header className="drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="ghost small" type="button" aria-label={t('Закрыть')} onClick={onClose}>✕</button>
        </header>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>,
    document.body,
  )
}
