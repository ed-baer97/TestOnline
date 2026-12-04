import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/kit.jsx'
import { Notice } from '../../components/admin/ui.jsx'
import { useClassTree } from '../../state/admin/structure.js'
import { useI18n } from '../../state/i18n.jsx'

export function Classes() {
  const { t } = useI18n()
  const { tree, error, notice, trackName, setTrackName, run, addTrack, actions } = useClassTree()

  return (
    <section className="stack">
      <PageHeader title={t('Классы')} />
      <Notice error={error} notice={notice} />
      {tree === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {tree?.sections.map((section) => (
        <div className="band-block" key={section.id}>
          <h2>{t(section.label)}</h2>
          {section.kind === 'school' && (
            <div className="accordion classes-grid">
              {section.grades.map((grade) => (
                <details key={grade.grade} open>
                  <summary>
                    {t(grade.label)}
                    <span className="muted"> {grade.classes.length ? grade.classes.map((item) => item.name).join(', ') : t('нет классов')}</span>
                  </summary>
                  {grade.classes.map((item) => (
                    <ClassLine key={item.id} item={item} actions={actions} onRun={run} />
                  ))}
                  <AddLine placeholder={`${grade.grade}а`} onAdd={(name) => actions.createClass({ grade: grade.grade, name })} onRun={run} />
                </details>
              ))}
            </div>
          )}
          {section.kind === 'students' && (
            <div className="stack">
              <form className="add-line" onSubmit={addTrack}>
                <input value={trackName} onChange={(event) => setTrackName(event.target.value)} placeholder={t('1 курс')} />
                <button className="primary" type="submit">{t('Добавить курс')}</button>
              </form>
              <div className="accordion classes-grid">
                {section.tracks.map((track) => (
                  <details key={track.id} open>
                    <summary>
                      {track.name}
                      <span className="muted"> {track.classes.length ? track.classes.map((item) => item.name).join(', ') : t('нет групп')}</span>
                    </summary>
                    <TrackName track={track} actions={actions} onRun={run} />
                    {track.classes.map((item) => (
                      <ClassLine key={item.id} item={item} actions={actions} onRun={run} />
                    ))}
                    <AddLine placeholder="ИС-21" onAdd={(name) => actions.createClass({ trackId: track.id, name })} onRun={run} />
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}
    </section>
  )
}

function AddLine({ placeholder, onAdd, onRun }) {
  const { t } = useI18n()
  const [name, setName] = useState('')

  async function submit(event) {
    event.preventDefault()
    await onRun(async () => {
      await onAdd(name)
      setName('')
    })
  }

  return (
    <form className="add-line" onSubmit={submit}>
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder={placeholder} />
      <button className="ghost" type="submit">{t('Добавить')}</button>
    </form>
  )
}

function ClassLine({ item, actions, onRun }) {
  const { t } = useI18n()
  const [name, setName] = useState(item.name)

  return (
    <div className="class-line">
      <form
        className="add-line"
        onSubmit={(event) => {
          event.preventDefault()
          onRun(() => actions.updateClass(item.id, { name }))
        }}
      >
        <input aria-label={t('Класс {name}', { name: item.name })} value={name} onChange={(event) => setName(event.target.value)} />
        <button className="ghost" type="submit">{t('Сохранить')}</button>
      </form>
      <Link className="text-badge" to={`/admin/learners?classId=${item.id}`}>
        {t('Тестируемых: {count}', { count: item.learners })}
      </Link>
      <button
        className="ghost"
        type="button"
        onClick={() => {
          if (window.confirm(t('Удалить «{name}»?', { name: item.name }))) onRun(() => actions.deleteClass(item.id))
        }}
      >
        {t('Удалить')}
      </button>
    </div>
  )
}

function TrackName({ track, actions, onRun }) {
  const { t } = useI18n()
  const [name, setName] = useState(track.name)

  return (
    <form
      className="add-line"
      onSubmit={(event) => {
        event.preventDefault()
        onRun(() => actions.updateTrack(track.id, { name }))
      }}
    >
      <input aria-label={t('Название курса')} value={name} onChange={(event) => setName(event.target.value)} />
      <button className="ghost" type="submit">{t('Переименовать')}</button>
      <button
        className="ghost"
        type="button"
        onClick={() => {
          if (window.confirm(t('Удалить курс «{name}»?', { name: track.name }))) onRun(() => actions.deleteTrack(track.id))
        }}
      >
        {t('Удалить курс')}
      </button>
    </form>
  )
}
