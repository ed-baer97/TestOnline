import { useEffect, useMemo, useState } from 'react'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { useHosts } from '../../state/admin/hosts.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export function HostsPanel({ isSuper = false }) {
  const { lang, t } = useI18n()
  const { hosts, regions, form, error, setError, notice, load, patch, create, saveHost, remove } = useHosts(isSuper)
  const [creating, setCreating] = useState(false)
  const [editingHost, setEditingHost] = useState(null)
  const [regionFilter, setRegionFilter] = useState('')

  useEffect(() => {
    if (notice) setCreating(false)
  }, [notice])

  const filteredHosts = useMemo(() => {
    if (!hosts) return []
    if (!isSuper || !regionFilter) return hosts
    return hosts.filter((person) => person.regionId === regionFilter)
  }, [hosts, isSuper, regionFilter])

  function confirmRemove(person) {
    if (window.confirm(t('Удалить ведущего {name}?', { name: person.displayName }))) remove(person)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Ведущие')}
        actions={(
          <button className="primary" type="button" disabled={isSuper && !regions.length} onClick={() => setCreating(true)}>
            {t('+ Создать ведущего')}
          </button>
        )}
      />
      <Notice error={error} notice={notice} />
      {isSuper && regions.length === 0 && hosts !== null && (
        <p className="muted">{t('Сначала создайте регион в разделе «Регионы».')}</p>
      )}
      {hosts === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {hosts && (
        <DataTable
          caption="Ведущие"
          rows={filteredHosts}
          search={(person) => `${person.displayName} ${person.login} ${pick(lang, person.regionName, person.regionNameKk)}`}
          toolbar={isSuper && regions.length > 0 ? (
            <select aria-label={t('Регион')} value={regionFilter} onChange={(event) => setRegionFilter(event.target.value)}>
              <option value="">{t('Все регионы')}</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
              ))}
            </select>
          ) : null}
          columns={[
            { key: 'displayName', label: 'Имя', render: (person) => <span className="cell-name">{person.displayName}</span> },
            { key: 'login', label: 'Логин', render: (person) => <code>{person.login}</code> },
            ...(isSuper ? [{
              key: 'regionName',
              label: 'Регион',
              value: (person) => pick(lang, person.regionName, person.regionNameKk) || t('Без региона'),
            }] : []),
            {
              key: 'actions',
              label: 'Действия',
              sortable: false,
              render: (person) => (
                <div className="row-actions">
                  <button className="ghost small" type="button" onClick={() => setEditingHost(person)}>{t('Изменить')}</button>
                  <button className="ghost small" type="button" onClick={() => confirmRemove(person)}>{t('Удалить')}</button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title={t('Создать ведущего')}>
        <form className="stack" onSubmit={create}>
          <label>
            {t('Имя')}
            <input name="displayName" value={form.displayName} onChange={patch} />
          </label>
          <label>
            {t('Логин')}
            <input
              name="login"
              autoComplete="off"
              placeholder="lector.name"
              title={t('3–32 символа латиницей: буквы, цифры, точка, _ или -')}
              value={form.login}
              onChange={patch}
            />
          </label>
          <label>
            {t('Пароль')}
            <input name="password" type="password" autoComplete="new-password" value={form.password} onChange={patch} />
          </label>
          {isSuper && (
            <label>
              {t('Регион')}
              <select name="regionId" value={form.regionId} onChange={patch}>
                {regions.length === 0 && <option value="">{t('Нет регионов')}</option>}
                {regions.map((region) => (
                  <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
                ))}
              </select>
            </label>
          )}
          <button className="primary" type="submit" disabled={isSuper && !form.regionId}>{t('Создать ведущего')}</button>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(editingHost)}
        onClose={() => setEditingHost(null)}
        title={editingHost?.displayName || t('Ведущий')}
        subtitle={editingHost?.login}
      >
        {editingHost && (
          <UserEditorForm
            key={editingHost.id}
            initialName={editingHost.displayName}
            initialTargetId={editingHost.regionId || ''}
            targetLabel={isSuper ? 'Регион' : undefined}
            targetKey={isSuper ? 'regionId' : undefined}
            renderTargetOptions={isSuper ? (() => (
              <>
                {!editingHost.regionId && <option value="">{t('Выберите регион')}</option>}
                {regions.map((region) => (
                  <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
                ))}
              </>
            )) : undefined}
            onSave={(body) => saveHost(editingHost.id, body)}
            onDone={async () => {
              await load()
              setEditingHost(null)
            }}
            onError={setError}
          />
        )}
      </Drawer>
    </section>
  )
}
