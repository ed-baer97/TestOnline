import { useEffect, useState } from 'react'
import { Drawer } from '../../components/Drawer.jsx'
import { PageHeader } from '../../components/kit.jsx'
import { Notice, UserEditorForm } from '../../components/admin/ui.jsx'
import { useEmployees } from '../../state/admin/employees.js'
import { downloadExistingEmployeesExcel, safeCsvCell, triggerDownload } from '../../state/export.js'
import { pick, useI18n } from '../../state/i18n.jsx'

function countNonEmptyLines(text) {
  return String(text || '').split(/\r?\n/).filter((line) => line.trim()).length
}

export function EmployeesPanel() {
  const { lang, t } = useI18n()
  const {
    employees,
    total,
    groups,
    filter,
    setFilter,
    searchText,
    setSearchText,
    form,
    bulkMode,
    setBulkMode,
    bulkGroupId,
    setBulkGroupId,
    fioText,
    setFioText,
    groupForm,
    setGroupForm,
    error,
    setError,
    notice,
    imported,
    setImported,
    importing,
    loadPage,
    load,
    patch,
    create,
    saveEmployee,
    remove,
    registerList,
    upload,
    exportExcel,
    addGroup,
    saveGroup,
    removeGroup,
  } = useEmployees()

  const [exporting, setExporting] = useState(false)
  const [exportingList, setExportingList] = useState(false)
  const [activeDrawer, setActiveDrawer] = useState('')
  const [editingEmployee, setEditingEmployee] = useState(null)
  const [groupDrafts, setGroupDrafts] = useState({})

  useEffect(() => {
    if (!imported) return
    setActiveDrawer((current) => (current === 'bulk' ? '' : current))
  }, [imported])

  useEffect(() => {
    if (!notice) return
    setActiveDrawer((current) => (current === 'create' ? '' : current))
  }, [notice])

  const lineCount = countNonEmptyLines(fioText)
  const templateHref = `/api/admin/employees/template?${bulkGroupId ? 'mode=fio&' : ''}lang=${lang}`

  function confirmRemove(person) {
    if (window.confirm(t('Удалить сотрудника {name}?', { name: person.displayName }))) remove(person)
  }

  function downloadPasswordsCsv() {
    if (!imported?.employees?.length) return
    const header = [t('Отдел'), t('ФИО'), t('Логин'), t('Пароль')]
    const lines = [header.map(safeCsvCell).join(';')]
    for (const person of imported.employees) {
      lines.push([
        person.groupName || '',
        person.displayName,
        person.login,
        person.password,
      ].map(safeCsvCell).join(';'))
    }
    const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' })
    triggerDownload(blob, 'paroli-sotrudnikov.csv')
  }

  async function downloadPasswordsExcel() {
    if (!imported?.employees?.length) return
    setError('')
    setExporting(true)
    try {
      const blob = await exportExcel(lang)
      if (blob) triggerDownload(blob, 'paroli-sotrudnikov.xlsx')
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
      await downloadExistingEmployeesExcel({ ...filter, lang })
    } catch (err) {
      setError(err.message)
    } finally {
      setExportingList(false)
    }
  }

  function groupDraft(group) {
    return groupDrafts[group.id] || { name: group.name, nameKk: group.nameKk || '' }
  }

  function patchGroupDraft(group, next) {
    setGroupDrafts((current) => ({
      ...current,
      [group.id]: { ...(current[group.id] || { name: group.name, nameKk: group.nameKk || '' }), ...next },
    }))
  }

  async function submitGroupEdit(group) {
    setError('')
    try {
      await saveGroup(group.id, groupDraft(group))
      setGroupDrafts((current) => {
        const next = { ...current }
        delete next[group.id]
        return next
      })
    } catch (err) {
      setError(err.message)
    }
  }

  const shown = employees?.length || 0

  return (
    <section className="stack">
      <PageHeader
        title={t('Сотрудники')}
        actions={(
          <>
            <button className="ghost" type="button" onClick={() => setActiveDrawer('groups')}>
              {t('Отделы')} ({groups.length})
            </button>
            <button className="ghost" type="button" onClick={() => setActiveDrawer('bulk')}>
              {t('Импорт списком / Excel')}
            </button>
            <button className="primary" type="button" onClick={() => setActiveDrawer('create')}>
              {t('+ Добавить сотрудника')}
            </button>
          </>
        )}
      />
      <Notice error={error} notice={notice} />

      <section className="toolbar-card">
        <div className="toolbar-row">
          <select aria-label={t('Отдел')} value={filter.groupId} onChange={(event) => setFilter((current) => ({ ...current, groupId: event.target.value }))}>
            <option value="">{t('Все отделы')}</option>
            <option value="__none__">{t('Без отдела')}</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>{pick(lang, group.name, group.nameKk)}</option>
            ))}
          </select>
          <input aria-label={t('Поиск')} type="search" placeholder={t('Имя или логин')} value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          <span className="muted toolbar-count">{employees === null ? t('Загрузка…') : t('Показано {shown} из {total}', { shown, total })}</span>
          {total > 0 && (
            <button className="ghost small" type="button" disabled={exportingList} onClick={downloadExistingList}>
              {t(exportingList ? 'Выгрузка…' : 'Скачать список (Excel)')}
            </button>
          )}
        </div>
      </section>

      {imported && (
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
          {imported.employees?.length > 0 && (
            <>
              <div className="row-actions">
                <button className="excel" type="button" disabled={exporting} onClick={downloadPasswordsExcel}>
                  {t(exporting ? 'Выгрузка…' : 'Скачать Excel (.xlsx)')}
                </button>
                <button className="ghost" type="button" onClick={downloadPasswordsCsv}>{t('Скачать CSV')}</button>
                <button className="ghost" type="button" onClick={() => setImported(null)}>{t('Скрыть')}</button>
              </div>
              <div className="table-wrap">
                <table className="mini-table">
                  <thead>
                    <tr><th>{t('Отдел')}</th><th>{t('ФИО')}</th><th>{t('Логин')}</th><th>{t('Пароль')}</th></tr>
                  </thead>
                  <tbody>
                    {imported.employees.map((person) => (
                      <tr key={person.id}>
                        <td>{person.groupName || <span className="muted">{t('Без отдела')}</span>}</td>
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
      )}

      {employees && (
        <figure className="chart table-card">
          {employees.length === 0 ? (
            <p className="muted table-empty">{t('Пока пусто.')}</p>
          ) : (
            <div className="table-wrap">
              <table className="mini-table data-table">
                <thead>
                  <tr>
                    <th>{t('ФИО')}</th>
                    <th>{t('Логин')}</th>
                    <th>{t('Отдел')}</th>
                    <th>{t('Действия')}</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((person) => (
                    <tr key={person.id}>
                      <td className="cell-name">{person.displayName}</td>
                      <td><code>{person.login}</code></td>
                      <td>{person.groupName ? pick(lang, person.groupName, person.groupNameKk) : <span className="muted">{t('Без отдела')}</span>}</td>
                      <td>
                        <div className="row-actions">
                          <button className="ghost small" type="button" onClick={() => setEditingEmployee(person)}>{t('Изменить')}</button>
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

      <Drawer open={activeDrawer === 'groups'} onClose={() => setActiveDrawer('')} title={t('Отделы')}>
        <div className="stack">
          <form className="stack" onSubmit={addGroup}>
            <label>
              {t('Отдел')}
              <input value={groupForm.name} onChange={(event) => setGroupForm((current) => ({ ...current, name: event.target.value }))} placeholder={t('Общий отдел')} />
            </label>
            <label>
              {t('Отдел, қазақша')}
              <input value={groupForm.nameKk} onChange={(event) => setGroupForm((current) => ({ ...current, nameKk: event.target.value }))} placeholder="Жалпы бөлім" />
            </label>
            <button className="primary" type="submit">{t('Добавить отдел')}</button>
          </form>
          {groups.length > 0 && (
            <div className="stack">
              {groups.map((group) => {
                const draft = groupDraft(group)
                const label = pick(lang, group.name, group.nameKk)
                return (
                  <div className="admin-form" key={group.id}>
                    <label>
                      {t('Название, русский')}
                      <input value={draft.name} onChange={(event) => patchGroupDraft(group, { name: event.target.value })} />
                    </label>
                    <label>
                      {t('Название, қазақша')}
                      <input value={draft.nameKk} onChange={(event) => patchGroupDraft(group, { nameKk: event.target.value })} />
                    </label>
                    <div className="row-actions">
                      <span className="muted">{t('Сотрудников: {count}', { count: group.employees })}</span>
                      <button className="primary small" type="button" onClick={() => submitGroupEdit(group)}>{t('Сохранить')}</button>
                      <button
                        className="ghost small"
                        type="button"
                        onClick={() => { if (window.confirm(t('Удалить отдел «{name}»?', { name: label }))) removeGroup(group) }}
                      >
                        {t('Удалить')}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Drawer>

      <Drawer open={activeDrawer === 'create'} onClose={() => setActiveDrawer('')} title={t('Новый сотрудник')}>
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
            {t('Отдел')}
            <select name="employeeGroupId" value={form.employeeGroupId} onChange={patch}>
              <option value="">{t('Без отдела')}</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{pick(lang, group.name, group.nameKk)}</option>
              ))}
            </select>
          </label>
          <button className="primary" type="submit">{t('Создать сотрудника')}</button>
        </form>
      </Drawer>

      <Drawer open={activeDrawer === 'bulk'} onClose={() => setActiveDrawer('')} title={t('Регистрация списком')} width={600}>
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
            {t('Отдел для списка')}
            <select value={bulkGroupId} onChange={(event) => setBulkGroupId(event.target.value)}>
              <option value="">{t(bulkMode === 'excel' ? 'Без отдела / по столбцу «Отдел»' : 'Без отдела')}</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{pick(lang, group.name, group.nameKk)}</option>
              ))}
            </select>
          </label>
          {bulkMode === 'list' ? (
            <form className="stack" onSubmit={registerList}>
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
                <button className="primary" type="submit" disabled={importing || !lineCount}>
                  {importing ? t('Регистрация…') : t('Зарегистрировать список')}
                </button>
                <span className="muted">{t('Строк в списке: {count}', { count: lineCount })}</span>
              </div>
            </form>
          ) : (
            <div className="stack">
              <p className="muted">
                {t('В файле можно указать столбцы «Отдел», «ФИО», «Логин», «Пароль» либо только «ФИО». Пустые логин и пароль сгенерируются автоматически.')}
              </p>
              <div className="row-actions">
                <a className="ghost" href={templateHref}>{t(bulkGroupId ? 'Шаблон Excel (ФИО)' : 'Шаблон Excel')}</a>
                <label className={`primary file-button${importing ? ' disabled' : ''}`}>
                  {importing ? t('Загрузка…') : t('Загрузить из Excel')}
                  <input className="sr-only" type="file" accept=".xlsx" disabled={importing} onChange={upload} />
                </label>
              </div>
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        open={Boolean(editingEmployee)}
        onClose={() => setEditingEmployee(null)}
        title={editingEmployee?.displayName || t('Сотрудник')}
        subtitle={editingEmployee?.login}
      >
        {editingEmployee && (
          <UserEditorForm
            key={editingEmployee.id}
            initialName={editingEmployee.displayName}
            initialTargetId={editingEmployee.employeeGroupId || ''}
            nameLabel="ФИО"
            targetLabel="Отдел"
            targetKey="employeeGroupId"
            renderTargetOptions={() => (
              <>
                <option value="">{t('Без отдела')}</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>{pick(lang, group.name, group.nameKk)}</option>
                ))}
              </>
            )}
            onSave={(body) => saveEmployee(editingEmployee.id, body)}
            onDone={async () => {
              await load()
              setEditingEmployee(null)
            }}
            onError={setError}
          />
        )}
      </Drawer>
    </section>
  )
}
