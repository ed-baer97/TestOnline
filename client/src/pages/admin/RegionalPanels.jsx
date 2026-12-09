import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { GroupChecks, Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { groupLabels } from '../../lib/bands.js'
import { useOrganizations, useOrgStaff } from '../../state/admin/organizations.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export function Organizations({ me }) {
  const { lang, t } = useI18n()
  const {
    organizations,
    districts,
    name,
    setName,
    nameKk,
    setNameKk,
    districtId,
    setDistrictId,
    districtName,
    setDistrictName,
    districtNameKk,
    setDistrictNameKk,
    groups,
    setGroups,
    error,
    setError,
    notice,
    editing,
    setEditing,
    create,
    remove,
    addDistrict,
    removeDistrict,
    seedCatalog,
    saveOrganization,
    organizationSaved,
  } = useOrganizations()
  const [drawer, setDrawer] = useState('')
  const [districtFilter, setDistrictFilter] = useState('')

  useEffect(() => {
    if (!notice) return
    setDrawer((current) => (current === 'create' ? '' : current))
  }, [notice])

  const canSeedMangystau = /манг[ыи]стау|маңғыстау/i.test(me?.regionName || '')
  const editingOrg = organizations?.find((item) => item.id === editing) || null

  const filteredOrgs = useMemo(() => {
    if (!organizations) return []
    if (!districtFilter) return organizations
    return organizations.filter((org) => org.districtId === districtFilter)
  }, [organizations, districtFilter])

  function confirmRemove(org) {
    if (window.confirm(t('Удалить организацию «{name}»?', { name: pick(lang, org.name, org.nameKk) }))) remove(org)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Организации')}
        actions={(
          <>
            {canSeedMangystau && (
              <button className="ghost" type="button" onClick={seedCatalog}>{t('Загрузить районы и школы Мангистау')}</button>
            )}
            <button className="ghost" type="button" onClick={() => setDrawer('districts')}>
              {t('Районы')} ({districts.length})
            </button>
            <button className="primary" type="button" onClick={() => setDrawer('create')}>
              {t('+ Организация')}
            </button>
          </>
        )}
      />
      <Notice error={error} notice={notice} />
      {organizations === null && !error && <p className="muted">{t('Загрузка…')}</p>}
      {organizations && (
        <DataTable
          caption="Организации"
          rows={filteredOrgs}
          defaultSort={{ key: 'learners', dir: 'desc' }}
          search={(org) => `${org.name} ${org.nameKk || ''} ${org.districtName || ''} ${org.districtNameKk || ''}`}
          toolbar={districts.length > 0 ? (
            <select aria-label={t('Район')} value={districtFilter} onChange={(event) => setDistrictFilter(event.target.value)}>
              <option value="">{t('Все районы')}</option>
              {districts.map((district) => (
                <option key={district.id} value={district.id}>{pick(lang, district.name, district.nameKk)}</option>
              ))}
            </select>
          ) : null}
          columns={[
            {
              key: 'name',
              label: 'Организация',
              value: (org) => pick(lang, org.name, org.nameKk),
              render: (org) => (
                <div>
                  <span className="cell-name">{pick(lang, org.name, org.nameKk)}</span>
                  {org.nameKk && org.name && org.nameKk !== org.name && (
                    <div className="muted cell-code">{lang === 'kk' ? org.name : org.nameKk}</div>
                  )}
                </div>
              ),
            },
            {
              key: 'district',
              label: 'Район',
              value: (org) => (org.districtName ? pick(lang, org.districtName, org.districtNameKk) : ''),
            },
            {
              key: 'groups',
              label: 'Группы',
              value: (org) => groupLabels(org.groups, t) || '',
              render: (org) => groupLabels(org.groups, t) || <span className="muted">{t('Группы не отмечены')}</span>,
            },
            { key: 'classes', label: 'Классов', num: true },
            {
              key: 'learners',
              label: 'Тестируемых',
              num: true,
              render: (org) => <Link to={`/admin/stats/organizations/${org.id}`}>{org.learners}</Link>,
            },
            {
              key: 'admins',
              label: 'Админов',
              num: true,
              render: (org) => <Link to={`/admin/staff?orgId=${org.id}`}>{org.admins}</Link>,
            },
            {
              key: 'actions',
              label: 'Действия',
              sortable: false,
              render: (org) => (
                <div className="row-actions">
                  <button className="ghost small" type="button" onClick={() => setEditing(org.id)}>{t('Изменить')}</button>
                  <button className="ghost small" type="button" onClick={() => confirmRemove(org)}>{t('Удалить')}</button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Drawer open={drawer === 'create'} onClose={() => setDrawer('')} title={t('Новая организация')}>
        <form className="stack" onSubmit={create}>
          <label>
            {t('Название')}
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t('Школа №3')} />
          </label>
          <label>
            {t('Название, қазақша')}
            <input value={nameKk} onChange={(event) => setNameKk(event.target.value)} placeholder="№3 мектеп" />
          </label>
          {districts.length > 0 && (
            <label>
              {t('Район')}
              <select value={districtId} onChange={(event) => setDistrictId(event.target.value)}>
                <option value="">{t('Выберите район')}</option>
                {districts.map((district) => (
                  <option key={district.id} value={district.id}>{pick(lang, district.name, district.nameKk)}</option>
                ))}
              </select>
            </label>
          )}
          <GroupChecks groups={groups} onChange={setGroups} />
          <button className="primary" type="submit" disabled={districts.length > 0 && !districtId}>{t('Создать организацию')}</button>
        </form>
      </Drawer>

      <Drawer open={drawer === 'districts'} onClose={() => setDrawer('')} title={t('Районы')}>
        <div className="stack">
          <form className="stack" onSubmit={addDistrict}>
            <label>
              {t('Район')}
              <input value={districtName} onChange={(event) => setDistrictName(event.target.value)} placeholder={t('Бейнеуский район')} />
            </label>
            <label>
              {t('Район, қазақша')}
              <input value={districtNameKk} onChange={(event) => setDistrictNameKk(event.target.value)} placeholder="Бейнеу ауданы" />
            </label>
            <button className="primary" type="submit">{t('Добавить район')}</button>
          </form>
          {districts.length > 0 && (
            <div className="stack">
              {districts.map((district) => {
                const label = pick(lang, district.name, district.nameKk)
                return (
                  <div className="class-line" key={district.id}>
                    <span>{label}</span>
                    <button className="ghost small" type="button" onClick={() => { if (window.confirm(t('Удалить район «{name}»?', { name: label }))) removeDistrict(district) }}>
                      {t('Удалить')}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={Boolean(editingOrg)}
        onClose={() => setEditing(null)}
        title={editingOrg ? pick(lang, editingOrg.name, editingOrg.nameKk) : t('Организация')}
      >
        {editingOrg && (
          <OrgEditor
            key={editingOrg.id}
            org={editingOrg}
            districts={districts}
            onSave={(body) => saveOrganization(editingOrg.id, body)}
            onSaved={organizationSaved}
            onError={setError}
          />
        )}
      </Drawer>
    </section>
  )
}

function OrgEditor({ org, districts, onSave, onSaved, onError }) {
  const { lang, t } = useI18n()
  const [name, setName] = useState(org.name)
  const [nameKk, setNameKk] = useState(org.nameKk || '')
  const [districtId, setDistrictId] = useState(org.districtId || '')
  const [groups, setGroups] = useState(org.groups)

  async function save(event) {
    event.preventDefault()
    onError('')
    try {
      await onSave({
        name,
        nameKk,
        districtId: districts.length ? districtId : org.districtId,
        groups,
      })
      await onSaved()
    } catch (err) {
      onError(err.message)
    }
  }

  return (
    <form className="stack" onSubmit={save}>
      <label>
        {t('Название')}
        <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        {t('Название, қазақша')}
        <input value={nameKk} onChange={(event) => setNameKk(event.target.value)} />
      </label>
      {districts.length > 0 && (
        <label>
          {t('Район')}
          <select value={districtId} onChange={(event) => setDistrictId(event.target.value)}>
            <option value="">{t('Выберите район')}</option>
            {districts.map((district) => (
              <option key={district.id} value={district.id}>{pick(lang, district.name, district.nameKk)}</option>
            ))}
          </select>
        </label>
      )}
      <GroupChecks groups={groups} onChange={setGroups} />
      <button className="primary" type="submit">{t('Сохранить')}</button>
    </form>
  )
}

export function OrgStaff() {
  const { lang, t } = useI18n()
  const [params, setParams] = useSearchParams()
  const { admins, requests, organizations, form, error, setError, notice, load, patch, create, remove, saveAdmin, approveRequest, rejectRequest } = useOrgStaff()
  const [creating, setCreating] = useState(false)
  const [editingAdmin, setEditingAdmin] = useState(null)
  const orgFilter = params.get('orgId') || ''

  useEffect(() => {
    if (notice) setCreating(false)
  }, [notice])

  const orgById = useMemo(
    () => new Map(organizations.map((org) => [org.id, pick(lang, org.name, org.nameKk)])),
    [organizations, lang],
  )

  const filteredAdmins = useMemo(() => {
    if (!admins) return []
    if (!orgFilter) return admins
    return admins.filter((person) => person.organizationId === orgFilter)
  }, [admins, orgFilter])

  function confirmRemove(person) {
    if (window.confirm(t('Удалить администратора {name}?', { name: person.displayName }))) remove(person)
  }

  return (
    <section className="stack">
      <PageHeader
        title={t('Админы организаций')}
        actions={(
          <button className="primary" type="button" disabled={!organizations.length} onClick={() => setCreating(true)}>
            {t('+ Создать администратора')}
          </button>
        )}
      />
      <Notice error={error} notice={notice} />
      {requests.length > 0 && (
        <DataTable
          caption="Заявки директоров"
          rows={requests}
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
          rows={filteredAdmins}
          search={(person) => `${person.displayName} ${person.login} ${orgById.get(person.organizationId) || ''}`}
          toolbar={organizations.length > 0 ? (
            <select
              aria-label={t('Организация')}
              value={orgFilter}
              onChange={(event) => {
                const next = new URLSearchParams(params)
                if (event.target.value) next.set('orgId', event.target.value)
                else next.delete('orgId')
                setParams(next, { replace: true })
              }}
            >
              <option value="">{t('Все организации')}</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>{pick(lang, org.name, org.nameKk)}</option>
              ))}
            </select>
          ) : null}
          columns={[
            { key: 'displayName', label: 'Имя', render: (person) => <span className="cell-name">{person.displayName}</span> },
            { key: 'login', label: 'Логин', render: (person) => <code>{person.login}</code> },
            {
              key: 'organization',
              label: 'Организация',
              value: (person) => orgById.get(person.organizationId) || '',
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
              placeholder="school.admin"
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
            {t('Организация')}
            <select name="organizationId" value={form.organizationId} onChange={patch}>
              {organizations.length === 0 && <option value="">{t('Сначала создайте организацию')}</option>}
              {organizations.map((org) => <option key={org.id} value={org.id}>{pick(lang, org.name, org.nameKk)}</option>)}
            </select>
          </label>
          <button className="primary" type="submit" disabled={!organizations.length}>{t('Создать администратора')}</button>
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
            initialTargetId={editingAdmin.organizationId}
            targetLabel="Организация"
            targetKey="organizationId"
            renderTargetOptions={() => organizations.map((org) => (
              <option key={org.id} value={org.id}>{pick(lang, org.name, org.nameKk)}</option>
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
