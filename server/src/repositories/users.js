import { db, isUniqueViolation } from '../infrastructure/db/index.js'
import { count, countsById, placeholders } from './sql.js'

// Ошибка вставки в users из-за уникального индекса по логину (без учёта регистра).
export function isLoginTaken(error) {
  return isUniqueViolation(error) && error?.constraint !== 'users_email_lower'
}

export function isEmailTaken(error) {
  return isUniqueViolation(error) && error?.constraint === 'users_email_lower'
}

export async function countUsers() {
  const row = await db.get('SELECT COUNT(*) AS n FROM users')
  return Number(row.n)
}

export async function insertHost({ id, login, passwordHash, createdAt }) {
  await db.run(
    'INSERT INTO users (id, login, password_hash, created_at) VALUES (?, ?, ?, ?)',
    id,
    login,
    passwordHash,
    createdAt,
  )
}

export async function findCredentials(login) {
  const value = String(login || '')
  if (value.includes('@')) {
    return db.get(
      'SELECT id, login, password_hash, role, status FROM users WHERE lower(email) = lower(?) OR lower(login) = lower(?)',
      value,
      value,
    )
  }
  return db.get('SELECT id, login, password_hash, role, status FROM users WHERE lower(login) = lower(?)', value)
}

// Пользователь вместе с регионом, организацией, классом и курсом — для профиля и сессии.
export async function findProfileRow(id) {
  return db.get(
    `SELECT u.id, u.login, u.email, u.role, u.status, u.password_hash, u.display_name, u.region_id, u.organization_id, u.class_id, u.employee_group_id,
            r.name AS region_name, r.name_kk AS region_name_kk, o.name AS organization_name,
            c.name AS class_name, c.grade, c.band, t.name AS track_name,
            eg.name AS employee_group_name, eg.name_kk AS employee_group_name_kk
     FROM users u
     LEFT JOIN regions r ON r.id = u.region_id
     LEFT JOIN organizations o ON o.id = u.organization_id
     LEFT JOIN classes c ON c.id = u.class_id
     LEFT JOIN tracks t ON t.id = c.track_id
     LEFT JOIN employee_groups eg ON eg.id = u.employee_group_id
     WHERE u.id = ?`,
    id,
  )
}

export async function findSuperAdmin() {
  return db.get("SELECT id FROM users WHERE role = 'super' LIMIT 1")
}

export async function findByLogin(login) {
  return db.get('SELECT id FROM users WHERE lower(login) = lower(?)', login)
}

export async function findByEmail(email) {
  return db.get('SELECT id FROM users WHERE lower(email) = lower(?)', email)
}

export async function insertSuperAdmin({ id, login, passwordHash, createdAt, displayName }) {
  await db.run(
    `INSERT INTO users (id, login, password_hash, created_at, role, display_name)
     VALUES (?, ?, ?, ?, 'super', ?)`,
    id,
    login,
    passwordHash,
    createdAt,
    displayName,
  )
}

export async function insertUser({ id, login, passwordHash, createdAt, role, displayName, regionId, organizationId, classId, employeeGroupId = null, email = null, status = 'active' }) {
  await db.run(
    `INSERT INTO users (id, login, password_hash, created_at, role, display_name, region_id, organization_id, class_id, employee_group_id, email, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    login,
    passwordHash,
    createdAt,
    role,
    displayName,
    regionId,
    organizationId,
    classId,
    employeeGroupId,
    email,
    status,
  )
}

export async function updatePasswordHash(id, passwordHash) {
  await db.run('UPDATE users SET password_hash = ? WHERE id = ?', passwordHash, id)
}

export async function deleteUser(id) {
  await db.run('DELETE FROM users WHERE id = ?', id)
}

// Администраторы регионов

export async function countRegionalAdmins() {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'regional'")
}

export async function countRegionalAdminsInRegion(regionId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'regional' AND region_id = ?", regionId)
}

export async function regionalAdminCountsByRegion() {
  const rows = await db.all("SELECT region_id AS id, COUNT(*) AS n FROM users WHERE role = 'regional' GROUP BY region_id")
  return new Map(rows.map((row) => [row.id, Number(row.n)]))
}

export async function listRegionalAdmins() {
  return db.all(
    `SELECT u.id, u.login, u.display_name, u.region_id, r.name AS region_name
     FROM users u JOIN regions r ON r.id = u.region_id
     WHERE u.role = 'regional'`,
  )
}

export async function findRegionalAdmin(id) {
  return db.get("SELECT id FROM users WHERE id = ? AND role = 'regional'", id)
}

export async function updateRegionalAdmin(id, { displayName, regionId }) {
  await db.run('UPDATE users SET display_name = ?, region_id = ? WHERE id = ?', displayName, regionId, id)
}

export async function deleteRegionalAdmin(id) {
  const result = await db.run("DELETE FROM users WHERE id = ? AND role = 'regional'", id)
  return result.changes
}

export async function countHostsInRegion(regionId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'host' AND region_id = ?", regionId)
}

export async function listHosts(regionId = null) {
  if (regionId) {
    return db.all(
      `SELECT u.id, u.login, u.display_name, u.region_id, r.name AS region_name, r.name_kk AS region_name_kk
       FROM users u LEFT JOIN regions r ON r.id = u.region_id
       WHERE u.role = 'host' AND u.region_id = ?`,
      regionId,
    )
  }
  return db.all(
    `SELECT u.id, u.login, u.display_name, u.region_id, r.name AS region_name, r.name_kk AS region_name_kk
     FROM users u LEFT JOIN regions r ON r.id = u.region_id
     WHERE u.role = 'host'`,
  )
}

export async function findHost(id, regionId = null) {
  if (regionId) {
    return db.get("SELECT id, region_id FROM users WHERE id = ? AND role = 'host' AND region_id = ?", id, regionId)
  }
  return db.get("SELECT id, region_id FROM users WHERE id = ? AND role = 'host'", id)
}

export async function updateHost(id, { displayName, regionId }) {
  await db.run("UPDATE users SET display_name = ?, region_id = ? WHERE id = ? AND role = 'host'", displayName, regionId, id)
}

export async function deleteHost(id, regionId = null) {
  const result = regionId
    ? await db.run("DELETE FROM users WHERE id = ? AND role = 'host' AND region_id = ?", id, regionId)
    : await db.run("DELETE FROM users WHERE id = ? AND role = 'host'", id)
  return result.changes
}

// Администраторы организаций

export async function countOrgAdmins(organizationId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'org' AND COALESCE(status, 'active') = 'active' AND organization_id = ?", organizationId)
}

export async function countOrgAdminsIn(organizationIds) {
  if (!organizationIds.length) return 0
  return count(`SELECT COUNT(*) AS n FROM users WHERE role = 'org' AND COALESCE(status, 'active') = 'active' AND organization_id IN (${placeholders(organizationIds)})`, ...organizationIds)
}

export async function orgAdminCountsByOrganization(organizationIds) {
  return countsById(
    `SELECT organization_id AS id, COUNT(*) AS n FROM users WHERE role = 'org' AND COALESCE(status, 'active') = 'active' AND organization_id IN (${placeholders(organizationIds)}) GROUP BY organization_id`,
    organizationIds,
  )
}

export async function listOrgAdminsInRegion(regionId) {
  return db.all(
    `SELECT u.id, u.login, u.display_name, u.organization_id, o.name AS organization_name
     FROM users u JOIN organizations o ON o.id = u.organization_id
     WHERE u.role = 'org' AND COALESCE(u.status, 'active') = 'active' AND o.region_id = ?`,
    regionId,
  )
}

export async function findOrgAdminInRegion(id, regionId) {
  return db.get(
    `SELECT u.id FROM users u JOIN organizations o ON o.id = u.organization_id
     WHERE u.id = ? AND u.role = 'org' AND COALESCE(u.status, 'active') = 'active' AND o.region_id = ?`,
    id,
    regionId,
  )
}

export async function updateOrgAdmin(id, { displayName, organizationId }) {
  await db.run('UPDATE users SET display_name = ?, organization_id = ? WHERE id = ?', displayName, organizationId, id)
}

// Тестируемые

export async function countLearnersInRegion(regionId) {
  return count(
    `SELECT COUNT(*) AS n FROM users u
     JOIN organizations o ON o.id = u.organization_id
     WHERE u.role = 'learner' AND o.region_id = ?`,
    regionId,
  )
}

export async function learnerCountsByRegion() {
  const rows = await db.all(
    `SELECT o.region_id AS id, COUNT(*) AS n
     FROM users u
     JOIN organizations o ON o.id = u.organization_id
     WHERE u.role = 'learner'
     GROUP BY o.region_id`,
  )
  return new Map(rows.map((row) => [row.id, Number(row.n)]))
}

export async function countLearnersInOrganization(organizationId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'learner' AND organization_id = ?", organizationId)
}

export async function countLearnersInClass(classId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'learner' AND class_id = ?", classId)
}

export async function learnerCountsByOrganization(organizationIds) {
  return countsById(
    `SELECT organization_id AS id, COUNT(*) AS n FROM users
     WHERE role = 'learner' AND organization_id IN (${placeholders(organizationIds)}) GROUP BY organization_id`,
    organizationIds,
  )
}

function learnerFilter({ organizationId, classId, search }) {
  const where = ["u.role = 'learner'", 'u.organization_id = ?']
  const params = [organizationId]
  if (classId) {
    where.push('u.class_id = ?')
    params.push(classId)
  }
  if (search) {
    where.push('(lower(u.display_name) LIKE lower(?) OR lower(u.login) LIKE lower(?))')
    params.push(`%${search}%`, `%${search}%`)
  }
  return { where, params }
}

export async function countLearners(filter) {
  const { where, params } = learnerFilter(filter)
  return count(
    `SELECT COUNT(*) AS n FROM users u WHERE ${where.join(' AND ')}`,
    ...params,
  )
}

export async function listLearners(filter, { limit, offset }) {
  const { where, params } = learnerFilter(filter)
  return db.all(
    `SELECT u.id, u.login, u.display_name, u.class_id, c.name AS class_name, c.grade, c.band, t.name AS track_name
     FROM users u
     JOIN classes c ON c.id = u.class_id
     LEFT JOIN tracks t ON t.id = c.track_id
     WHERE ${where.join(' AND ')}
     ORDER BY c.band, c.grade, t.name, c.name, u.display_name, u.login
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  )
}

export async function findLearner(id, organizationId) {
  return db.get(
    "SELECT id FROM users WHERE id = ? AND role = 'learner' AND organization_id = ?",
    id,
    organizationId,
  )
}

export async function updateLearner(id, { displayName, classId }) {
  await db.run('UPDATE users SET display_name = ?, class_id = ? WHERE id = ?', displayName, classId, id)
}

async function removeLearner(id, sql, ...params) {
  return db.tx(async (tx) => {
    const result = await tx.run(sql, id, ...params)
    if (result.changes) await tx.run('DELETE FROM lesson_attempts WHERE user_id = ?', id)
    return result.changes
  })
}

export function deleteLearner(id, organizationId) {
  return removeLearner(id, "DELETE FROM users WHERE id = ? AND role = 'learner' AND organization_id = ?", organizationId)
}

// Логины в нижнем регистре, которые уже заняты. Запрос идёт пачками по 500, чтобы не упереться в лимит параметров.
export async function findTakenLogins(logins) {
  const taken = new Set()
  for (let start = 0; start < logins.length; start += 500) {
    const chunk = logins.slice(start, start + 500)
    const found = await db.all(`SELECT login FROM users WHERE lower(login) IN (${placeholders(chunk)})`, ...chunk)
    for (const item of found) taken.add(String(item.login).toLowerCase())
  }
  return taken
}

export async function findTakenLoginsByPrefixes(prefixes) {
  const unique = [...new Set(prefixes.map((item) => String(item || '').toLowerCase()).filter(Boolean))]
  const taken = new Set()
  for (let start = 0; start < unique.length; start += 100) {
    const chunk = unique.slice(start, start + 100)
    const where = chunk.map(() => "lower(login) LIKE ? ESCAPE '\\'").join(' OR ')
    const params = chunk.map((prefix) => `${prefix.replace(/[\\%_]/g, '\\$&')}%`)
    const found = await db.all(`SELECT login FROM users WHERE ${where}`, ...params)
    for (const item of found) taken.add(String(item.login).toLowerCase())
  }
  return taken
}

export async function insertLearners(learners) {
  if (!learners.length) return
  const runBatch = async (queryable, chunk) => {
    const values = []
    const params = []
    for (const item of chunk) {
      values.push('(?, ?, ?, ?, ?, ?, ?, ?)')
      params.push(item.id, item.login, item.passwordHash, item.createdAt, 'learner', item.displayName, item.organizationId, item.classId)
    }
    await queryable.run(
      `INSERT INTO users (id, login, password_hash, created_at, role, display_name, organization_id, class_id)
       VALUES ${values.join(', ')}`,
      ...params,
    )
  }
  if (learners.length <= 500) {
    await runBatch(db, learners)
    return
  }
  await db.tx(async (tx) => {
    for (let start = 0; start < learners.length; start += 500) {
      await runBatch(tx, learners.slice(start, start + 500))
    }
  })
}

export async function insertLearner(item) {
  await db.run(
    `INSERT INTO users (id, login, password_hash, created_at, role, display_name, organization_id, class_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    item.id, item.login, item.passwordHash, item.createdAt, 'learner', item.displayName, item.organizationId, item.classId,
  )
}

// Сотрудники региона

export async function countEmployeesInRegion(regionId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'employee' AND region_id = ?", regionId)
}

export async function countEmployeesInGroup(groupId) {
  return count("SELECT COUNT(*) AS n FROM users WHERE role = 'employee' AND employee_group_id = ?", groupId)
}

function employeeFilter({ regionId, groupId, search }) {
  const where = ["u.role = 'employee'", 'u.region_id = ?']
  const params = [regionId]
  if (groupId === '__none__') {
    where.push('u.employee_group_id IS NULL')
  } else if (groupId) {
    where.push('u.employee_group_id = ?')
    params.push(groupId)
  }
  if (search) {
    where.push('(lower(u.display_name) LIKE lower(?) OR lower(u.login) LIKE lower(?))')
    params.push(`%${search}%`, `%${search}%`)
  }
  return { where, params }
}

export async function countEmployees(filter) {
  const { where, params } = employeeFilter(filter)
  return count(
    `SELECT COUNT(*) AS n FROM users u WHERE ${where.join(' AND ')}`,
    ...params,
  )
}

export async function listEmployees(filter, { limit, offset }) {
  const { where, params } = employeeFilter(filter)
  return db.all(
    `SELECT u.id, u.login, u.display_name, u.employee_group_id, eg.name AS group_name, eg.name_kk AS group_name_kk
     FROM users u
     LEFT JOIN employee_groups eg ON eg.id = u.employee_group_id
     WHERE ${where.join(' AND ')}
     ORDER BY COALESCE(eg.name, ''), u.display_name, u.login
     LIMIT ? OFFSET ?`,
    ...params,
    limit,
    offset,
  )
}

export async function findEmployee(id, regionId) {
  return db.get(
    "SELECT id, employee_group_id FROM users WHERE id = ? AND role = 'employee' AND region_id = ?",
    id,
    regionId,
  )
}

export async function updateEmployee(id, { displayName, employeeGroupId }) {
  await db.run(
    'UPDATE users SET display_name = ?, employee_group_id = ? WHERE id = ?',
    displayName,
    employeeGroupId || null,
    id,
  )
}

export function deleteEmployee(id, regionId) {
  return removeLearner(id, "DELETE FROM users WHERE id = ? AND role = 'employee' AND region_id = ?", regionId)
}

export async function insertEmployees(employees) {
  if (!employees.length) return
  const runBatch = async (queryable, chunk) => {
    const values = []
    const params = []
    for (const item of chunk) {
      values.push('(?, ?, ?, ?, ?, ?, ?, ?)')
      params.push(item.id, item.login, item.passwordHash, item.createdAt, 'employee', item.displayName, item.regionId, item.employeeGroupId || null)
    }
    await queryable.run(
      `INSERT INTO users (id, login, password_hash, created_at, role, display_name, region_id, employee_group_id)
       VALUES ${values.join(', ')}`,
      ...params,
    )
  }
  if (employees.length <= 500) {
    await runBatch(db, employees)
    return
  }
  await db.tx(async (tx) => {
    for (let start = 0; start < employees.length; start += 500) {
      await runBatch(tx, employees.slice(start, start + 500))
    }
  })
}

export async function insertEmployee(item) {
  await db.run(
    `INSERT INTO users (id, login, password_hash, created_at, role, display_name, region_id, employee_group_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    item.id,
    item.login,
    item.passwordHash,
    item.createdAt,
    'employee',
    item.displayName,
    item.regionId,
    item.employeeGroupId || null,
  )
}
