import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { useLearners } from '../../state/admin/learners.js'
import { downloadExistingLearnersExcel, safeCsvCell, triggerDownload } from '../../state/export.js'
import { pick, useI18n } from '../../state/i18n.jsx'
import { ClassOptGroups, ImportedLearnersSummary, QuickClassCreator } from './learnersParts.jsx'

function countNonEmptyLines(text) {
  return String(text || '').split(/\r?\n/).filter((line) => line.trim()).length
}

export function Learners({ isSuper = false }) {
  const { lang, t } = useI18n()
  const [params] = useSearchParams()
  const {
    targetsLoaded,
    regions,
    organizations,
    regionId,
    changeRegion,
    organizationId,
    changeOrganization,
    selectedOrganization,
    tree,
    learners,
    total,
    groups,
    filter,
    setFilter,
    searchText,
    setSearchText,
    form,
    bulkMode,
    setBulkMode,
    bulkClassId,
    setBulkClassId,
    fioText,
    setFioText,
    error,
    setError,
    notice,
    imported,
    setImported,
    importing,
    loadPage,
    load,
    patch,
    quickCreateTrack,
    quickCreateClass,
    create,
    remove,
    registerList,
    upload,
    exportExcel,
    saveLearner,
  } = useLearners(isSuper, {
    regionId: params.get('regionId') || '',
    organizationId: params.get('orgId') || '',
    classId: params.get('classId') || '',
  })
  const [exporting, setExporting] = useState(false)
  const [exportingList, setExportingList] = useState(false)
  const [activeDrawer, setActiveDrawer] = useState('')
  const [editingLearner, setEditingLearner] = useState(null)

  useEffect(() => {
    if (!imported) return
    setActiveDrawer((current) => (current === 'bulk' ? '' : current))
  }, [imported])

  useEffect(() => {
    if (!notice) return
    setActiveDrawer((current) => (current === 'create' ? '' : current))
  }, [notice])

  const orgLabel = selectedOrganization ? pick(lang, selectedOrganization.name, selectedOrganization.nameKk) : ''
  const lineCount = countNonEmptyLines(fioText)
  const useFioTemplate = Boolean(bulkClassId)
  const templateHref = `/api/admin/learners/template?${useFioTemplate ? 'mode=fio&' : ''}lang=${lang}`
  const showOrgContent = !isSuper || Boolean(organizationId)

  function confirmRemove(person) {
    if (window.confirm(t('Удалить {name}?', { name: person.displayName }))) remove(person)
  }

  function downloadPasswordsCsv() {
    if (!imported?.learners?.length) return
    const hasOrg = Boolean(imported.organizationName)
    const header = [
      ...(hasOrg ? [t('Организация')] : []),
      t('Класс'),
      t('ФИО'),
      t('Логин'),
      t('Пароль'),
    ]
    const lines = [header.map(safeCsvCell).join(';')]
    for (const person of imported.learners) {
      const cells = [
        ...(hasOrg ? [imported.organizationName] : []),
        t(person.classLabel),
        person.displayName,
        person.login,
        person.password,
      ]
      lines.push(cells.map(safeCsvCell).join(';'))
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    triggerDownload(blob, 'paroli-testiruemyh.csv')
  }

  async function downloadPasswordsExcel() {
    if (!imported?.learners?.length) return
    setError('')
    setExporting(true)
    try {
      const blob = await exportExcel(lang, t)
      if (blob) triggerDownload(blob, 'paroli-testiruemyh.xlsx')
    } catch (err) {
      setError(err.message)
    } finally {
      setExporting(false)
    }
  }

  async function downloadExistingList() {
    setError('')
    setExportingList(true)
    try {
      await downloadExistingLearnersExcel({
        ...(isSuper ? { organizationId } : {}),
        ...filter,
        lang,
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setExportingList(false)
    }
  }

  const shown = learners?.length || 0

  return (
    <section className="stack">
      <PageHeader
        title={t('Тестируемые')}
        subtitle={orgLabel || undefined}
        actions={(
          <>
            {isSuper && organizationId && tree && (
              <button className="ghost" type="button" onClick={() => setActiveDrawer('classes')}>
                {t('Классы организации')}
              </button>
            )}
            <button className="ghost" type="button" disabled={!showOrgContent} onClick={() => setActiveDrawer('bulk')}>
              {t('Импорт списком / Excel')}
            </button>
            <button className="primary" type="button" disabled={!showOrgContent || !groups.length} onClick={() => setActiveDrawer('create')}>
              {t('+ Добавить тестируемого')}
            </button>
          </>
        )}
      />
      <Notice error={error} notice={notice} />
      <section className="toolbar-card">
        {isSuper && (
          <div className="scope-grid">
            <label>
              {t('Регион')}
              <select value={regionId} onChange={(event) => changeRegion(event.target.value)} disabled={!regions.length}>
                {!regions.length && <option value="">{t('Нет регионов')}</option>}
                {regions.map((region) => (
                  <option key={region.id} value={region.id}>{pick(lang, region.name, region.nameKk)}</option>
                ))}
              </select>
            </label>
            <label>
              {t('Организация')}
              <select value={organizationId} onChange={(event) => changeOrganization(event.target.value)} disabled={!organizations.length}>
                {!organizations.length && <option value="">{t('Нет организаций')}</option>}
                {organizations.map((org) => {
                  const name = pick(lang, org.name, org.nameKk)
                  const district = org.districtName ? pick(lang, org.districtName, org.districtNameKk) : ''
                  return <option key={org.id} value={org.id}>{district ? `${name} (${district})` : name}</option>
                })}
              </select>
            </label>
          </div>
        )}
        {isSuper && !targetsLoaded && <p className="muted">{t('Загрузка…')}</p>}
        {isSuper && targetsLoaded && regions.length === 0 && <p className="muted">{t('Сначала создайте регион в разделе «Регионы».')}</p>}
        {isSuper && targetsLoaded && regions.length > 0 && organizations.length === 0 && <p className="muted">{t('В этом регионе пока нет организаций.')}</p>}
        {showOrgContent && (
          <div className="toolbar-row">
            <select aria-label={t('Класс')} value={filter.classId} onChange={(event) => setFilter((current) => ({ ...current, classId: event.target.value }))}>
              <option value="">{t('Все классы')}</option>
              <ClassOptGroups groups={groups} t={t} />
            </select>
            <input aria-label={t('Поиск')} type="search" placeholder={t('Имя или логин')} value={searchText} onChange={(event) => setSearchText(event.target.value)} />
            <span className="muted toolbar-count">{learners === null ? t('Загрузка…') : t('Показано {shown} из {total}', { shown, total })}</span>
            {total > 0 && (
              <button className="ghost small" type="button" disabled={exportingList} onClick={downloadExistingList}>
                {t(exportingList ? 'Выгрузка…' : 'Скачать список (Excel)')}
              </button>
            )}
          </div>
        )}
      </section>

      {showOrgContent && !isSuper && groups.length === 0 && (
        <p className="muted">{t('Сначала создайте класс, затем сюда можно добавить тестируемого.')}</p>
      )}

      <ImportedLearnersSummary
        imported={imported}
        exporting={exporting}
        onDownloadExcel={downloadPasswordsExcel}
        onDownloadCsv={downloadPasswordsCsv}
        onDismiss={() => setImported(null)}
      />

      {showOrgContent && learners && (
        <figure className="chart table-card">
          {learners.length === 0 ? (
            <p className="muted table-empty">{t('Пока пусто.')}</p>
          ) : (
            <div className="table-wrap">
              <table className="mini-table data-table">
                <thead>
                  <tr>
                    <th>{t('ФИО')}</th>
                    <th>{t('Логин')}</th>
                    <th>{t('Класс')}</th>
                    <th>{t('Действия')}</th>
                  </tr>
                </thead>
                <tbody>
                  {learners.map((person) => (
                    <tr key={person.id}>
                      <td className="cell-name">{person.displayName}</td>
                      <td><code>{person.login}</code></td>
                      <td>{t(person.classLabel)}</td>
                      <td>
                        <div className="row-actions">
                          <button className="ghost small" type="button" onClick={() => setEditingLearner(person)}>{t('Изменить')}</button>
                          <button className="ghost small" type="button" onClick={() => confirmRemove(person)}>{t('Удалить')}</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {shown < total && (
            <div className="table-foot">
              <button className="ghost small" type="button" onClick={() => loadPage(shown).catch((err) => setError(err.message))}>
                {t('Показать ещё')}
              </button>
            </div>
          )}
        </figure>
      )}

      <Drawer
        open={activeDrawer === 'create'}
        onClose={() => setActiveDrawer('')}
        title={t('Новый тестируемый')}
        subtitle={orgLabel || undefined}
      >
        <form className="stack" onSubmit={create}>
          <label>
            {t('ФИО')}
            <input name="displayName" value={form.displayName} onChange={patch} />
          </label>
          <label>
            {t('Логин')}
            <input
              name="login"
              autoComplete="off"
              placeholder={t('Автоматически')}
              title={t('3–32 символа латиницей: буквы, цифры, точка, _ или -')}
              value={form.login}
              onChange={patch}
            />
          </label>
          <label>
            {t('Пароль')}
            <input name="password" type="password" autoComplete="new-password" placeholder={t('Автоматически')} value={form.password} onChange={patch} />
          </label>
          <label>
            {t('Класс')}
            <select name="classId" value={form.classId} onChange={patch}>
              {groups.length === 0 && <option value="">{t('Нет классов')}</option>}
              <ClassOptGroups groups={groups} t={t} />
            </select>
          </label>
          <button className="primary" type="submit" disabled={!groups.length}>{t('Создать тестируемого')}</button>
        </form>
      </Drawer>

      <Drawer
        open={activeDrawer === 'bulk'}
        onClose={() => setActiveDrawer('')}
        title={t('Регистрация списком')}
        subtitle={orgLabel || undefined}
        width={600}
      >
        <div className="stack">
          <div className="mode-tabs">
            <button className={bulkMode === 'list' ? 'primary' : 'ghost'} type="button" onClick={() => setBulkMode('list')}>
              {t('Список ФИО')}
            </button>
            <button className={bulkMode === 'excel' ? 'primary' : 'ghost'} type="button" onClick={() => setBulkMode('excel')}>
              {t('Файл Excel (.xlsx)')}
            </button>
          </div>
          <label>
            {t('Класс для списка')}
            <select
              value={bulkClassId ?? ''}
              onChange={(event) => setBulkClassId(event.target.value)}
              disabled={bulkMode === 'list' && !groups.length}
            >
              {bulkMode === 'excel' && <option value="">{t('По столбцу «Класс» в файле')}</option>}
              {bulkMode === 'list' && !groups.length && <option value="">{t('Нет классов')}</option>}
              <ClassOptGroups groups={groups} t={t} />
            </select>
          </label>
          {bulkMode === 'list' ? (
            <form className="stack" onSubmit={(event) => registerList(event, orgLabel)}>
              <label>
                {t('ФИО')}
                <textarea
                  rows={8}
                  value={fioText}
                  onChange={(event) => setFioText(event.target.value)}
                  placeholder={'Иванов Иван Иванович\nПетрова Анна Сергеевна\nҚасымова Аида Серікқызы'}
                />
              </label>
              <p className="muted">
                {t('По одному ФИО на строку. Логин и пароль сгенерируются автоматически. Можно вставить список из Word, Excel или мессенджера.')}
              </p>
              <div className="row-actions">
                <button className="primary" type="submit" disabled={importing || !groups.length || !bulkClassId || !lineCount}>
                  {importing ? t('Регистрация…') : t('Зарегистрировать список')}
                </button>
                <span className="muted">{t('Строк в списке: {count}', { count: lineCount })}</span>
              </div>
            </form>
          ) : (
            <div className="stack">
              <p className="muted">
                {useFioTemplate
                  ? t('В файле достаточно одного столбца «ФИО» (или столбцы «Фамилия», «Имя», «Отчество»). Логин и пароль сгенерируются автоматически. Столбец «Класс» — по желанию.')
                  : t('В файле укажите столбцы «Класс» и «ФИО» (или «Класс», «Имя», «Логин», «Пароль»). Пустые логин и пароль сгенерируются автоматически.')}
              </p>
              <div className="row-actions">
                <a className="ghost" href={templateHref}>{t(useFioTemplate ? 'Шаблон Excel (ФИО)' : 'Шаблон Excel')}</a>
                <label className={`primary file-button${importing || !groups.length ? ' disabled' : ''}`}>
                  {importing ? t('Загрузка…') : t('Загрузить из Excel')}
                  <input className="sr-only" type="file" accept=".xlsx" disabled={importing || !groups.length} onChange={(event) => upload(event, orgLabel)} />
                </label>
              </div>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={activeDrawer === 'classes' && isSuper && Boolean(organizationId && tree)}
        onClose={() => setActiveDrawer('')}
        title={t('Классы организации')}
        subtitle={orgLabel || undefined}
      >
        {tree && (
          <QuickClassCreator
            tree={tree}
            onCreateTrack={quickCreateTrack}
            onCreateClass={quickCreateClass}
            onError={setError}
          />
        )}
      </Drawer>

      <Drawer
        open={Boolean(editingLearner)}
        onClose={() => setEditingLearner(null)}
        title={editingLearner?.displayName || t('Тестируемый')}
        subtitle={editingLearner ? `${editingLearner.login} · ${t(editingLearner.classLabel)}` : undefined}
      >
        {editingLearner && (
          <UserEditorForm
            key={editingLearner.id}
            initialName={editingLearner.displayName}
            initialTargetId={editingLearner.classId}
            nameLabel="ФИО"
            targetLabel="Класс"
            targetKey="classId"
            renderTargetOptions={() => <ClassOptGroups groups={groups} t={t} />}
            onSave={(body) => saveLearner(editingLearner.id, body)}
            onDone={async () => {
              await load()
              setEditingLearner(null)
            }}
            onError={setError}
          />
        )}
      </Drawer>
    </section>
  )
}
