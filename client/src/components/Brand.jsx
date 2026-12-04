import { Link } from 'react-router-dom'

export function Brand({ to, showName = false, subtitle = '' }) {
  const mark = <img className="brand-mark" src="/department-logo.png?v=afm" alt="Saqbol" />
  const body = showName ? (
    <>
      {mark}
      <span className="brand-text">
        <strong>Saqbol</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
    </>
  ) : mark
  if (!to) return <p className="brand">{body}</p>
  return <Link className="brand" to={to}>{body}</Link>
}
