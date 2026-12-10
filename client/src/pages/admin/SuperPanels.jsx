import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader, SearchBox } from '../../components/kit.jsx'
import { DataTable } from '../../components/table.jsx'
import { GroupChecks, Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { api } from '../../api/index.js'
import { useRegionSchools } from '../../state/admin/organizations.js'
import { useRegionalStaff, useRegions } from '../../state/admin/regions.js'
import { triggerDownload } from '../../state/export.js'
import { pick, useI18n } from '../../state/i18n.jsx'

export function Regions() {
  const { lang, t } = useI18n()
  const { regions, name, setName, nameKk, setNameKk, error, notice, create } = useRegions()
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (!notice) return
    setCreating(false)
  }, [notice])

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
      <p className="muted">{t('Откройте регион, чтобы изменить его, добавить школы и администраторов.')}</p>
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

    </section>
  )
}

function schoolColumns(lang, t, onRemove) {
  return [
    {
      key: 'name',
      label: 'Школа',
      value: (org) => pick(lang, org.name, org.nameKk),
      render: (org) => <span className="cell-name">{pick(lang, org.name, org.nameKk)}</span>,
    },
    {
      key: 'actions',
      label: 'Действия',
      sortable: false,
      render: (org) => (
        <button
          className="ghost small"
          type="button"
          onClick={() => {
            if (window.confirm(t('Удалить организацию «{name}»?', { name: pick(lang, org.name, org.nameKk) }))) onRemove(org)
          }}
        >
          {t('Удалить')}
        </button>
      ),
    },
  ]
}

function SchoolsByDistrict({ organizations, districts, onRemove }) {
  const { lang, t } = useI18n()
  const [query, setQuery] = useState('')
  const needle = query.trim().toLocaleLowerCase('ru')
  const filtered = organizations.filter((org) => {
    if (!needle) return true
    return `${org.name} ${org.nameKk || ''} ${org.districtName || ''} ${org.districtNameKk || ''}`.toLocaleLowerCase('ru').includes(needle)
  })
  const named = districts
    .map((district) => ({
      id: district.id,
      name: pick(lang, district.name, district.nameKk),
      schools: filtered.filter((org) => org.districtId === district.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  const loose = filtered.filter((org) => !org.districtId || !districts.some((district) => district.id === org.districtId))
  const groups = loose.length ? [...named, { id: '', name: t('Без района'), schools: loose }] : named

  if (!districts.length) {
    return (
      <DataTable
        caption="Школы"
        rows={filtered}
        search={(org) => `${org.name} ${org.nameKk || ''}`}
        columns={schoolColumns(lang, t, onRemove)}
      />
    )
  }

  const visible = needle ? groups.filter((group) => group.schools.length) : groups
  return (
    <div className="stack">
      <SearchBox value={query} onChange={setQuery} placeholder="Поиск школы" />
      {!visible.length && <p className="muted">{t('Ничего не найдено')}</p>}
      <div className="accordion">
        {visible.map((group) => (
          <details key={group.id || 'none'} open={visible.length === 1 || Boolean(needle)}>
            <summary>
              <span className="summary-line">
                <span>{group.name}</span>
                <span className="muted">{t('Школ: {count}', { count: group.schools.length })}</span>
              </span>
            </summary>
            <div className="stack">
              {group.schools.length ? (
                <DataTable
                  caption={group.name}
                  rows={group.schools}
                  columns={schoolColumns(lang, t, onRemove)}
                />
              ) : (
                <p className="muted">{t('В этом районе пока нет школ.')}</p>
              )}
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

export function RegionalStaff() {
  const { regionId = '' } = useParams()
  const navigate = useNavigate()
  const { lang, t } = useI18n()
  const { admins, requests, regions, form, error, setError, notice, load, patch, create, remove, saveAdmin, approveRequest, rejectRequest } = useRegionalStaff()
  const regionTools = useRegions()
  const schools = useRegionSchools(regionId)
  const [creating, setCreating] = useState(false)
  const [editingAdmin, setEditingAdmin] = useState(null)
  const [editingRegion, setEditingRegion] = useState(false)
  const [schoolsOpen, setSchoolsOpen] = useState(false)

  useEffect(() => {
    if (notice) setCreating(false)
  }, [notice])

  useEffect(() => {
    if (regionTools.notice) setEditingRegion(false)
  }, [regionTools.notice])

  useEffect(() => {
    if (schools.notice === 'Школа добавлена') setSchoolsOpen(false)
  }, [schools.notice])

  const region = regions.find((item) => item.id === regionId) || null
  const regionName = region ? pick(lang, region.name, region.nameKk) : ''
  const regionAdmins = useMemo(
    () => (admins || []).filter((person) => person.regionId === regionId),
    [admins, regionId],
  )
  const regionRequests = requests.filter((item) => item.regionId === regionId)

  const regionDraft = region ? (regionTools.drafts[region.id] || { name: region.name, nameKk: region.nameKk || '' }) : null

  function confirmRemove(person) {
    if (window.confirm(t('Удалить администратора {name}?', { name: person.displayName }))) remove(person)
  }

  async function confirmRemoveRegion() {
    if (!region) return
    if (!window.confirm(t('Удалить регион «{name}»?', { name: regionName }))) return
    if (await regionTools.remove(region)) navigate('/admin/regions')
  }

  async function downloadTemplate() {
    try {
      triggerDownload(await api.schoolsTemplate(lang), 'shkoly-shablon.xlsx')
    } catch (err) {
      setError(err.message)
    }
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
        actions={region ? (
          <>
            <button className="ghost" type="button" onClick={() => setEditingRegion(true)}>{t('Изменить')}</button>
            <button className="ghost" type="button" onClick={() => setSchoolsOpen(true)}>{t('Загрузить школы')}</button>
            <button className="ghost" type="button" onClick={confirmRemoveRegion}>{t('Удалить')}</button>
            <button className="primary" type="button" onClick={() => setCreating(true)}>{t('+ Создать администратора')}</button>
          </>
        ) : null}
      />
      <Notice error={error || regionTools.error || schools.error} notice={notice || regionTools.notice || schools.notice} />
      <div className="section-head">
        <h2>{t('Школы')}</h2>
      </div>
      {schools.organizations === null && !schools.error && <p className="muted">{t('Загрузка…')}</p>}
      {schools.organizations && (
        <SchoolsByDistrict
          organizations={schools.organizations}
          districts={schools.districts}
          onRemove={schools.removeSchool}
        />
      )}
      <div className="section-head">
        <h2>{t('Администраторы')}</h2>
      </div>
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

      <Drawer open={editingRegion} onClose={() => setEditingRegion(false)} title={regionName || t('Регион')}>
        {region && regionDraft && (
          <form className="stack" onSubmit={(event) => regionTools.rename(event, region.id)}>
            <label>
              {t('Название, русский')}
              <input
                value={regionDraft.name}
                onChange={(event) => regionTools.setDrafts((current) => ({
                  ...current,
                  [region.id]: { ...(current[region.id] || regionDraft), name: event.target.value },
                }))}
              />
            </label>
            <label>
              {t('Название, қазақша')}
              <input
                value={regionDraft.nameKk}
                onChange={(event) => regionTools.setDrafts((current) => ({
                  ...current,
                  [region.id]: { ...(current[region.id] || regionDraft), nameKk: event.target.value },
                }))}
              />
            </label>
            <button className="primary" type="submit">{t('Сохранить')}</button>
          </form>
        )}
      </Drawer>

      <Drawer open={schoolsOpen} onClose={() => setSchoolsOpen(false)} title={t('Загрузить школы')}>
        <div className="stack">
          <Notice error={schools.error} notice={schools.notice} />
          <form className="stack" onSubmit={schools.createSchool}>
            <h2>{t('Добавить школу')}</h2>
            <label>
              {t('Школа')}
              <input value={schools.name} onChange={(event) => schools.setName(event.target.value)} placeholder={t('Школа №3')} />
            </label>
            <label>
              {t('Название, қазақша')}
              <input value={schools.nameKk} onChange={(event) => schools.setNameKk(event.target.value)} placeholder="№3 мектеп" />
            </label>
            {schools.districts.length > 0 && (
              <label>
                {t('Район')}
                <select value={schools.districtId} onChange={(event) => schools.setDistrictId(event.target.value)}>
                  <option value="">{t('Выберите район')}</option>
                  {schools.districts.map((district) => (
                    <option key={district.id} value={district.id}>{pick(lang, district.name, district.nameKk)}</option>
                  ))}
                </select>
              </label>
            )}
            <GroupChecks groups={schools.groups} onChange={schools.setGroups} />
            <button className="primary" type="submit" disabled={schools.districts.length > 0 && !schools.districtId}>{t('Добавить школу')}</button>
          </form>
          <form className="stack" onSubmit={schools.addDistrict}>
            <label>
              {t('Новый район')}
              <input value={schools.districtName} onChange={(event) => schools.setDistrictName(event.target.value)} placeholder={t('Бейнеуский район')} />
            </label>
            <button className="ghost" type="submit">{t('Добавить район')}</button>
          </form>
          <form className="stack" onSubmit={(event) => event.preventDefault()}>
            <h2>{t('Файл Excel')}</h2>
            <p className="muted">{t('Столбцы: школа, название на казахском и район. Район можно не заполнять, если в регионе районов ещё нет.')}</p>
            <div className="row-actions">
              <button className="ghost" type="button" onClick={downloadTemplate}>{t('Скачать шаблон')}</button>
              <label className={`primary file-button${schools.importing ? ' disabled' : ''}`}>
                {t(schools.importing ? 'Загрузка…' : 'Загрузить Excel')}
                <input
                  className="sr-only"
                  type="file"
                  accept=".xlsx"
                  disabled={schools.importing}
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    event.target.value = ''
                    if (file) schools.uploadSchools(file)
                  }}
                />
              </label>
            </div>
          </form>
        </div>
      </Drawer>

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
