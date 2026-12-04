import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { Notice } from '../../components/admin/ui.jsx'
import { useRegionalStaff, useRegions } from '../../state/admin/regions.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export function Regions() {
  const { lang, t } = useI18n()
  const { regions, name, setName, nameKk, setNameKk, drafts, setDrafts, error, notice, create, rename, seed, remove } = useRegions()
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState('')

  useEffect(() => {
    if (notice && creating) setCreating(false)
  }, [notice, creating])

  useEffect(() => {
    if (notice && editingId) setEditingId('')
  }, [notice, editingId])

  const editingRegion = regions?.find((item) => item.id === editingId) || null
  const editingDraft = editingRegion ? (drafts[editingRegion.id] || { name: editingRegion.name, nameKk: editingRegion.nameKk || '' }) : null

  function confirmRemove(region) {
    if (window.confirm(t('Удалить регион «{name}»?', { name: pick(lang, region.name, region.nameKk) }))) remove(region)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Регионы')}
        actions={(
          <button className="primary" type="button" onClick={() => setCreating(true)}>
            {t('+ Создать регион')}
          </button>
        )}
      />
      <Notice error={error} notice={notice} />
      {regions === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {regions && (
        <DataTable
          caption="Регионы"
          rows={regions}
          defaultSort={{ key: 'learners', dir: 'desc' }}
          search={(region) => `${region.name} ${region.nameKk || ''}`}
          columns={[
            {
              key: 'name',
              label: 'Регион',
              value: (region) => pick(lang, region.name, region.nameKk),
              render: (region) => (
                <div>
                  <span className="cell-name">{pick(lang, region.name, region.nameKk)}</span>
                  {region.nameKk && region.name && region.nameKk !== region.name && (
                    <div className="muted cell-code">{lang === 'kk' ? region.name : region.nameKk}</div>
                  )}
                </div>
              ),
            },
            {
              key: 'organizations',
              label: 'Организаций',
              num: true,
              render: (region) => <Link to={`/admin/stats/region/${region.id}`}>{region.organizations}</Link>,
            },
            {
              key: 'admins',
              label: 'Админов',
              num: true,
              render: (region) => <Link to={`/admin/staff?regionId=${region.id}`}>{region.admins}</Link>,
            },
            {
              key: 'learners',
              label: 'Тестируемых',
              num: true,
              render: (region) => <Link to={`/admin/learners?regionId=${region.id}`}>{region.learners}</Link>,
            },
            {
              key: 'actions',
              label: 'Действия',
              sortable: false,
              render: (region) => (
                <div className="row-actions">
                  <button className="ghost small" type="button" onClick={() => setEditingId(region.id)}>{t('Изменить')}</button>
                  {/манг[ыи]стау|маңғыстау/i.test(`${region.name} ${region.nameKk || ''}`) && (
                    <button className="ghost small" type="button" onClick={() => seed(region)}>{t('Загрузить школы')}</button>
                  )}
                  <button className="ghost small" type="button" onClick={() => confirmRemove(region)}>{t('Удалить')}</button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title={t('Новый регион')}>
        <form className="stack" onSubmit={create}>
          <label>
            {t('Новый регион')}
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('Мангыстауская область')} />
          </label>
          <label>
            {t('Название, қазақша')}
            <input value={nameKk} onChange={(event) => setNameKk(event.target.value)} placeholder="Маңғыстау облысы" />
          </label>
          <button className="primary" type="submit">{t('Создать регион')}</button>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(editingRegion)}
        onClose={() => setEditingId('')}
        title={editingRegion ? pick(lang, editingRegion.name, editingRegion.nameKk) : t('Регион')}
      >
        {editingRegion && editingDraft && (
          <form className="stack" onSubmit={(event) => rename(event, editingRegion.id)}>
            <label>
              {t('Название, русский')}
              <input
                value={editingDraft.name}
                onChange={(event) => setDrafts((current) => ({
                  ...current,
                  [editingRegion.id]: { ...(current[editingRegion.id] || editingDraft), name: event.target.value },
                }))}
              />
            </label>
            <label>
              {t('Название, қазақша')}
              <input
                value={editingDraft.nameKk}
                onChange={(event) => setDrafts((current) => ({
                  ...current,
                  [editingRegion.id]: { ...(current[editingRegion.id] || editingDraft), nameKk: event.target.value },
                }))}
              />
            </label>
            <button className="primary" type="submit">{t('Сохранить')}</button>
          </form>
        )}
      </Drawer>
    </section>
  )
}

export function RegionalStaff() {
  const { lang, t } = useI18n()
  const [params, setParams] = useSearchParams()
  const { admins, regions, form, error, setError, notice, load, patch, create, remove, saveAdmin } = useRegionalStaff()
  const [creating, setCreating] = useState(false)
  const [editingAdmin, setEditingAdmin] = useState(null)
  const regionFilter = params.get('regionId') || ''

  useEffect(() => {
    if (notice && creating) setCreating(false)
  }, [notice, creating])

  const regionById = useMemo(
    () => new Map(regions.map((region) => [region.id, pick(lang, region.name, region.nameKk)])),
    [regions, lang],
  )

  const filteredAdmins = useMemo(() => {
    if (!admins) return []
    if (!regionFilter) return admins
    return admins.filter((person) => person.regionId === regionFilter)
  }, [admins, regionFilter])

  function confirmRemove(person) {
    if (window.confirm(t('Удалить администратора {name}?', { name: person.displayName }))) remove(person)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Админы областей')}
        actions={(
          <button className="primary" type="button" disabled={!regions.length} onClick={() => setCreating(true)}>
            {t('+ Создать администратора')}
          </button>
        )}
      />
      <Notice error={error} notice={notice} />
      {admins === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {admins && (
        <DataTable
          caption="Администраторы"
          rows={filteredAdmins}
          search={(person) => `${person.displayName} ${person.login} ${regionById.get(person.regionId) || ''}`}
          toolbar={regions.length > 0 ? (
            <select
              aria-label={t('Регион')}
              value={regionFilter}
              onChange={(event) => {
                const next = new URLSearchParams(params)
                if (event.target.value) next.set('regionId', event.target.value)
                else next.delete('regionId')
                setParams(next, { replace: true })
              }}
            >
              <option value="">{t('Все регионы')}</option>
              {regions.map((region) => (
                <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
              ))}
            </select>
          ) : null}
          columns={[
            { key: 'displayName', label: 'Имя', render: (person) => <span className="cell-name">{person.displayName}</span> },
            { key: 'login', label: 'Логин', render: (person) => <code>{person.login}</code> },
            {
              key: 'region',
              label: 'Регион',
              value: (person) => regionById.get(person.regionId) || '',
            },
            {
              key: 'actions',
              label: 'Действия',
              sortable: false,
              render: (person) => (
                <div className="row-actions">
                  <button className="ghost small" type="button" onClick={() => setEditingAdmin(person)}>{t('Изменить')}</button>
                  <button className="ghost small" type="button" onClick={() => confirmRemove(person)}>{t('Удалить')}</button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer open={creating} onClose={() => setCreating(false)} title={t('Создать администратора')}>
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
              placeholder="admin.region"
              title={t('3–32 символа латиницей: буквы, цифры, точка, _ или -')}
              value={form.login}
              onChange={patch}
            />
          </label>
          <label>
            {t('Пароль')}
            <input name="password" type="password" autoComplete="new-password" value={form.password} onChange={patch} />
          </label>
          <label>
            {t('Регион')}
            <select name="regionId" value={form.regionId} onChange={patch}>
              {regions.length === 0 && <option value="">{t('Сначала создайте регион')}</option>}
              {regions.map((region) => <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>)}
            </select>
          </label>
          <button className="primary" type="submit" disabled={!regions.length}>{t('Создать администратора')}</button>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(editingAdmin)}
        onClose={() => setEditingAdmin(null)}
        title={editingAdmin?.displayName || t('Администратор')}
        subtitle={editingAdmin?.login}
      >
        {editingAdmin && (
          <RegionAdminEditor
            key={editingAdmin.id}
            person={editingAdmin}
            regions={regions}
            onSave={(body) => saveAdmin(editingAdmin.id, body)}
            onDone={async () => {
              await load()
              setEditingAdmin(null)
            }}
            onError={setError}
          />
        )}
      </Drawer>
    </section>
  )
}

function RegionAdminEditor({ person, regions, onSave, onDone, onError }) {
  const { lang, t } = useI18n()
  const [displayName, setDisplayName] = useState(person.displayName)
  const [regionId, setRegionId] = useState(person.regionId)
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)

  async function save(event) {
    event.preventDefault()
    onError('')
    setSaving(true)
    try {
      await onSave({ displayName, regionId, password })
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
        {t('Имя')}
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
      </label>
      <label>
        {t('Регион')}
        <select value={regionId} onChange={(event) => setRegionId(event.target.value)}>
          {regions.map((region) => <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>)}
        </select>
      </label>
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
