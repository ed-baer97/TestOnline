import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../state/i18n.jsx'

export function Drawer({ open, onClose, title, subtitle, width = 520, children }) {
  const { t } = useI18n()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return undefined
    const root = document.documentElement
    const scrollbar = window.innerWidth - root.clientWidth
    const prevOverflow = root.style.overflow
    const prevPadding = document.body.style.paddingRight
    root.style.overflow = 'hidden'
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`
    function onKey(event) {
      if (event.key === 'Escape') onCloseRef.current?.()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      root.style.overflow = prevOverflow
      document.body.style.paddingRight = prevPadding
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <div className="drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCloseRef.current?.() }}>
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
