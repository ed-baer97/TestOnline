import { db } from '../infrastructure/db/index.js'
import { count } from './sql.js'

function mapGroup(row) {
  return {
    id: row.id,
    regionId: row.region_id,
    name: row.name,
    nameKk: row.name_kk || '',
    employees: Number(row.employees || 0),
    createdAt: row.created_at,
  }
}

export async function listGroups(regionId) {
  const rows = await db.all(
    `SELECT g.id, g.region_id, g.name, g.name_kk, g.created_at,
            (SELECT COUNT(*) FROM users u WHERE u.role = 'employee' AND u.employee_group_id = g.id) AS employees
       FROM employee_groups g
      WHERE g.region_id = ?
      ORDER BY g.name ASC, g.id ASC`,
    regionId,
  )
  return rows.map(mapGroup)
}

export async function listGroupNames(regionId) {
  return db.all('SELECT id, name, name_kk FROM employee_groups WHERE region_id = ?', regionId)
}

export async function findGroup(id, regionId) {
  const row = await db.get(
    `SELECT g.id, g.region_id, g.name, g.name_kk, g.created_at,
            (SELECT COUNT(*) FROM users u WHERE u.role = 'employee' AND u.employee_group_id = g.id) AS employees
       FROM employee_groups g
      WHERE g.id = ? AND g.region_id = ?`,
    id,
    regionId,
  )
  return row ? mapGroup(row) : null
}

export async function countGroupsInRegion(regionId) {
  return count('SELECT COUNT(*) AS n FROM employee_groups WHERE region_id = ?', regionId)
}

export async function insertGroup({ id, regionId, name, nameKk = '', createdAt }) {
  await db.run(
    `INSERT INTO employee_groups (id, region_id, name, name_kk, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    id,
    regionId,
    name,
    nameKk,
    createdAt,
  )
}

export async function updateGroup(id, { name, nameKk = '' }) {
  await db.run('UPDATE employee_groups SET name = ?, name_kk = ? WHERE id = ?', name, nameKk, id)
}

export async function deleteGroup(id) {
  await db.run('DELETE FROM employee_groups WHERE id = ?', id)
}
