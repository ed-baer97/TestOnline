import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { useRegionalStaff, useRegions } from '../../state/admin/regions.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export function Regions() {
  const { lang, t } = useI18n()
  const { regions, name, setName, nameKk, setNameKk, drafts, setDrafts, error, notice, create, rename, seed, remove } = useRegions()
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState('')

  useEffect(() => {
    if (!notice) return
    setCreating(false)
    setEditingId('')
  }, [notice])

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
      <p className="muted">{t('Чтобы добавить администратора, откройте регион.')}</p>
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
                  <Link className="cell-name" to={`/admin/regions/${region.id}`}>{pick(lang, region.name, region.nameKk)}</Link>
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
              render: (region) => <Link to={`/admin/regions/${region.id}`}>{region.admins}</Link>,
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
  const { regionId = '' } = useParams()
  const { lang, t } = useI18n()
  const { admins, requests, regions, form, error, setError, notice, load, patch, create, remove, saveAdmin, approveRequest, rejectRequest } = useRegionalStaff()
  const [creating, setCreating] = useState(false)
  const [editingAdmin, setEditingAdmin] = useState(null)

  useEffect(() => {
    if (notice) setCreating(false)
  }, [notice])

  const region = regions.find((item) => item.id === regionId) || null
  const regionName = region ? pick(lang, region.name, region.nameKk) : ''
  const regionAdmins = useMemo(
    () => (admins || []).filter((person) => person.regionId === regionId),
    [admins, regionId],
  )
  const regionRequests = requests.filter((item) => item.regionId === regionId)

  function confirmRemove(person) {
    if (window.confirm(t('Удалить администратора {name}?', { name: person.displayName }))) remove(person)
  }

  if (admins && regions.length > 0 && !region) {
    return (
      <section className="stack">
        <PageHeader backTo="/admin/regions" backLabel="К регионам" title={t('Регион не найден')} />
      </section>
    )
  }

  return (
    <section className="stack" id="admins">
      <PageHeader
        backTo="/admin/regions"
        backLabel="К регионам"
        title={regionName || t('Регион')}
        subtitle={t('Администраторы области')}
        actions={(
          <button className="primary" type="button" disabled={!region} onClick={() => setCreating(true)}>
            {t('+ Создать администратора')}
          </button>
        )}
      />
      <Notice error={error} notice={notice} />
      {regionRequests.length > 0 && (
        <DataTable
          caption="Заявки директоров"
          rows={regionRequests}
          search={(person) => `${person.displayName} ${person.login} ${person.email} ${person.organizationName}`}
          columns={[
            { key: 'displayName', label: 'Имя', render: (person) => <span className="cell-name">{person.displayName}</span> },
            { key: 'login', label: 'Логин', render: (person) => <code>{person.login}</code> },
            { key: 'email', label: 'Почта' },
            {
              key: 'organizationName',
              label: 'Организация',
              value: (person) => pick(lang, person.organizationName, person.organizationNameKk),
            },
            {
              key: 'actions',
              label: 'Действия',
              sortable: false,
              render: (person) => (
                <div className="row-actions">
                  <button className="primary small" type="button" onClick={() => approveRequest(person)}>{t('Одобрить')}</button>
                  <button className="ghost small" type="button" onClick={() => rejectRequest(person)}>{t('Отклонить')}</button>
                </div>
              ),
            },
          ]}
        />
      )}
      {admins === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {admins && (
        <DataTable
          caption="Администраторы"
          rows={regionAdmins}
          search={(person) => `${person.displayName} ${person.login}`}
          columns={[
            { key: 'displayName', label: 'Имя', render: (person) => <span className="cell-name">{person.displayName}</span> },
            { key: 'login', label: 'Логин', render: (person) => <code>{person.login}</code> },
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
        <form className="stack" onSubmit={(event) => create(event, regionId)}>
          <p className="muted">{t('Регион')}: {regionName}</p>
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
          <button className="primary" type="submit" disabled={!region}>{t('Создать администратора')}</button>
        </form>
      </Drawer>

      <Drawer
        open={Boolean(editingAdmin)}
        onClose={() => setEditingAdmin(null)}
        title={editingAdmin?.displayName || t('Администратор')}
        subtitle={editingAdmin?.login}
      >
        {editingAdmin && (
          <UserEditorForm
            key={editingAdmin.id}
            initialName={editingAdmin.displayName}
            initialTargetId={editingAdmin.regionId}
            targetLabel="Регион"
            targetKey="regionId"
            renderTargetOptions={() => regions.map((region) => (
              <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
            ))}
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
