import { useState } from 'react'
import { BANDS } from '../../lib/bands.js'
import { formatNumber } from '../../lib/format.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { BarChart } from '../charts.jsx'

export function Notice({ error, notice }) {
  const { t } = useI18n()
  return (
    <>
      {error && <p className="form-error">{t(error)}</p>}
      {notice && <p className="saved">{t(notice)}</p>}
    </>
  )
}

export function GroupChecks({ groups, onChange }) {
  const { t } = useI18n()
  return (
    <div className="checks">
      {BANDS.map((band) => (
        <label className="check" key={band.id}>
          <input
            type="checkbox"
            checked={Boolean(groups[band.id])}
            onChange={(event) => onChange({ ...groups, [band.id]: event.target.checked })}
          />
          {t(band.label)}
        </label>
      ))}
    </div>
  )
}

function groupMeta(group, lang, t) {
  return t('{organizations} орг. · {classes} кл. · {learners} тест. · {admins} адм.', {
    organizations: formatNumber(group.organizations, lang),
    classes: formatNumber(group.classes, lang),
    learners: formatNumber(group.learners, lang),
    admins: formatNumber(group.admins, lang),
  })
}

function MiniTable({ columns, rows }) {
  const { t } = useI18n()
  return (
    <div className="table-wrap">
      <table className="mini-table">
        <thead>
          <tr>{columns.map((column) => <th key={column}>{t(column)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, index) => (
                <td key={`${row.key}-${index}`}>{typeof cell === 'string' ? t(cell) : cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DashboardChart({ item }) {
  const { lang, t } = useI18n()
  const groups = item.groups?.length > 1 ? item.groups : null
  if (!groups) {
    return (
      <BarChart
        caption={t(item.caption)}
        items={item.items.map((entry) => ({ ...entry, label: t(entry.label) }))}
      />
    )
  }
  return (
    <figure className="chart chart-span">
      <figcaption>{t(item.caption)}</figcaption>
      <div className="accordion">
        {groups.map((group) => (
          <details key={group.key}>
            <summary>
              <span className="summary-line">
                <span>{pick(lang, group.name, group.nameKk)}</span>
                <span className="muted">{groupMeta(group, lang, t)}</span>
              </span>
            </summary>
            <BarChart
              plain
              order="value"
              items={group.items.map((entry) => ({ ...entry, label: t(entry.label) }))}
              limit={group.items.length}
            />
          </details>
        ))}
      </div>
    </figure>
  )
}

function DashboardTable({ table }) {
  const { lang, t } = useI18n()
  const groups = table.groups?.length > 1 ? table.groups : null
  return (
    <figure className="chart">
      <figcaption>{t(table.caption)}</figcaption>
      {groups ? (
        <div className="accordion">
          {groups.map((group) => (
            <details key={group.key}>
              <summary>
                <span className="summary-line">
                  <span>{pick(lang, group.name, group.nameKk)}</span>
                  <span className="muted">{groupMeta(group, lang, t)}</span>
                </span>
              </summary>
              <MiniTable columns={table.columns} rows={group.rows} />
            </details>
          ))}
        </div>
      ) : (
        <MiniTable columns={table.columns} rows={table.rows} />
      )}
    </figure>
  )
}

export function DashboardView({ stats }) {
  const { t } = useI18n()
  if (!stats) return <p className="muted">{t('Загрузка…')}</p>
  const charts = stats.charts.filter((item) => item.items.length)
  const summary = charts.filter((item) => !(item.groups?.length > 1))
  const byDistrict = charts.filter((item) => item.groups?.length > 1)
  return (
    <section className="dashboard">
      {stats.note && <p className="muted">{t(stats.note)}</p>}
      <div className="stat-grid">
        {stats.cards.map((card) => (
          <article className="stat-card" key={card.label}>
            <span>{t(card.label)}</span>
            <strong>{card.value}</strong>
          </article>
        ))}
      </div>
      {summary.length > 0 && (
        <div className="chart-grid">
          {summary.map((item) => <DashboardChart key={item.caption} item={item} />)}
        </div>
      )}
      {byDistrict.map((item) => <DashboardChart key={item.caption} item={item} />)}
      {stats.table?.rows?.length > 0 && <DashboardTable table={stats.table} />}
    </section>
  )
}

export function UserEditorForm({
  initialName,
  initialTargetId,
  nameLabel = 'Имя',
  targetLabel,
  targetKey,
  renderTargetOptions,
  onSave,
  onDone,
  onError,
}) {
  const { t } = useI18n()
  const [displayName, setDisplayName] = useState(initialName)
  const [targetId, setTargetId] = useState(initialTargetId)
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)

  const hasTarget = Boolean(targetKey && renderTargetOptions)

  async function save(event) {
    event.preventDefault()
    onError('')
    setSaving(true)
    try {
      const body = { displayName, password }
      if (hasTarget) body[targetKey] = targetId
      await onSave(body)
      setPassword('')
      await onDone()
    } catch (err) {
      onError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="stack" onSubmit={save}>
      <label>
        {t(nameLabel)}
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
      </label>
      {hasTarget && (
        <label>
          {t(targetLabel)}
          <select value={targetId} onChange={(event) => setTargetId(event.target.value)}>
            {renderTargetOptions()}
          </select>
        </label>
      )}
      <label>
        {t('Новый пароль')}
        <input
          type="password"
          autoComplete="new-password"
          placeholder={t('Оставьте пустым, чтобы не менять')}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <button className="primary" type="submit" disabled={saving}>{t(saving ? 'Сохранение…' : 'Сохранить')}</button>
    </form>
  )
}
