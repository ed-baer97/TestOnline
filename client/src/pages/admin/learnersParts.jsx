import { useState } from 'react'
import { useI18n } from '../../state/i18n.jsx'

export function ClassOptGroups({ groups, t }) {
  return groups.map((group) => (
    <optgroup key={group.label} label={t(group.label)}>
      {group.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </optgroup>
  ))
}

export function QuickClassCreator({ tree, onCreateTrack, onCreateClass, onError }) {
  const { t } = useI18n()
  const schoolGrades = (tree?.sections || [])
    .filter((section) => section.kind === 'school')
    .flatMap((section) => section.grades)
  const studentSection = (tree?.sections || []).find((section) => section.kind === 'students') || null
  const [grade, setGrade] = useState('')
  const [className, setClassName] = useState('')
  const [trackName, setTrackName] = useState('')
  const [trackId, setTrackId] = useState('')
  const [groupName, setGroupName] = useState('')

  const effectiveGrade = schoolGrades.some((item) => String(item.grade) === String(grade))
    ? grade
    : (schoolGrades[0]?.grade ?? '')
  const tracks = studentSection?.tracks || []
  const effectiveTrackId = tracks.some((item) => item.id === trackId)
    ? trackId
    : (tracks[0]?.id || '')

  async function addSchoolClass(event) {
    event.preventDefault()
    onError('')
    try {
      await onCreateClass({ grade: Number(effectiveGrade), name: className })
      setClassName('')
    } catch (err) {
      onError(err.message)
    }
  }

  async function addTrack(event) {
    event.preventDefault()
    onError('')
    try {
      const created = await onCreateTrack(trackName)
      setTrackName('')
      setTrackId(created.id)
    } catch (err) {
      onError(err.message)
    }
  }

  async function addGroup(event) {
    event.preventDefault()
    onError('')
    try {
      await onCreateClass({ trackId: effectiveTrackId, name: groupName })
      setGroupName('')
    } catch (err) {
      onError(err.message)
    }
  }

  if (!schoolGrades.length && !studentSection) return null

  return (
    <div className="stack">
      {schoolGrades.length > 0 && (
        <form className="stack" onSubmit={addSchoolClass}>
          <label>
            {t('Школьный класс')}
            <select value={effectiveGrade} onChange={(event) => setGrade(event.target.value)}>
              {schoolGrades.map((item) => <option key={item.grade} value={item.grade}>{t(item.label)}</option>)}
            </select>
          </label>
          <label>
            {t('Класс')}
            <input
              value={className}
              onChange={(event) => setClassName(event.target.value)}
              placeholder={effectiveGrade ? `${effectiveGrade}а` : '5а'}
            />
          </label>
          <button className="primary" type="submit">{t('Добавить класс')}</button>
        </form>
      )}
      {studentSection && (
        <>
          <form className="stack" onSubmit={addTrack}>
            <label>
              {t('Название курса')}
              <input
                value={trackName}
                onChange={(event) => setTrackName(event.target.value)}
                placeholder={t('1 курс')}
              />
            </label>
            <button className="ghost" type="submit">{t('Добавить курс')}</button>
          </form>
          {tracks.length > 0 && (
            <form className="stack" onSubmit={addGroup}>
              <label>
                {t('Название курса')}
                <select value={effectiveTrackId} onChange={(event) => setTrackId(event.target.value)}>
                  {tracks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label>
                {t('Группа студентов')}
                <input
                  value={groupName}
                  onChange={(event) => setGroupName(event.target.value)}
                  placeholder="ИС-21"
                />
              </label>
              <button className="primary" type="submit">{t('Добавить группу')}</button>
            </form>
          )}
        </>
      )}
    </div>
  )
}

export function ImportedLearnersSummary({
  imported,
  exporting,
  onDownloadExcel,
  onDownloadCsv,
  onDismiss,
}) {
  const { t } = useI18n()
  if (!imported) return null
  return (
    <section className="admin-form">
      {imported.errors?.length > 0 && (
        <details open={!imported.created}>
          <summary>{t('Пропущено строк: {count}', { count: imported.errors.length })}</summary>
          <ul className="muted">
            {imported.errors.slice(0, 50).map((line) => <li key={line}>{t(line)}</li>)}
            {imported.errors.length > 50 && <li>{t('…и ещё {count}', { count: imported.errors.length - 50 })}</li>}
          </ul>
        </details>
      )}
      {imported.learners?.length > 0 && (
        <>
          <div className="row-actions">
            <button className="excel" type="button" disabled={exporting} onClick={onDownloadExcel}>
              {t(exporting ? 'Выгрузка…' : 'Скачать Excel (.xlsx)')}
            </button>
            <button className="ghost" type="button" onClick={onDownloadCsv}>{t('Скачать CSV')}</button>
            <button className="ghost" type="button" onClick={onDismiss}>{t('Скрыть')}</button>
          </div>
          <div className="table-wrap">
            <table className="mini-table">
              <thead>
                <tr><th>{t('Класс')}</th><th>{t('ФИО')}</th><th>{t('Логин')}</th><th>{t('Пароль')}</th></tr>
              </thead>
              <tbody>
                {imported.learners.map((person) => (
                  <tr key={person.id}>
                    <td>{t(person.classLabel)}</td>
                    <td>{person.displayName}</td>
                    <td>{person.login}</td>
                    <td><code>{person.password}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
