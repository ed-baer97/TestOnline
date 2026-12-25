import { db } from '../infrastructure/db/index.js'

// Снимок живой комнаты (JSON) + индексированные class_id, region_id, employee_group_id и status для быстрого поиска приватных комнат.
export async function saveLiveRoom(code, payload, updatedAt, classId = null, status = null, regionId = null, employeeGroupId = null) {
  await db.run(
    `INSERT INTO live_rooms (code, payload, updated_at, class_id, status, region_id, employee_group_id) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET
       payload = excluded.payload,
       updated_at = excluded.updated_at,
       class_id = excluded.class_id,
       status = excluded.status,
       region_id = excluded.region_id,
       employee_group_id = excluded.employee_group_id`,
    code,
    payload,
    updatedAt,
    classId,
    status,
    regionId,
    employeeGroupId,
  )
}

export async function listLiveRooms() {
  return db.all('SELECT code, payload FROM live_rooms')
}

export async function listLiveRoomCodesByClass(classId) {
  return db.all(
    `SELECT code FROM live_rooms
      WHERE (class_id = ? AND COALESCE(status, '') <> 'podium')
         OR (class_id IS NULL AND region_id IS NULL AND payload LIKE ?)`,
    classId,
    `%${classId}%`,
  )
}

export async function listLiveRoomCodesByRegion(regionId) {
  return db.all(
    `SELECT code FROM live_rooms
      WHERE region_id = ? AND COALESCE(status, '') <> 'podium'`,
    regionId,
  )
}

export async function readLiveRoom(code) {
  const row = await db.get('SELECT payload FROM live_rooms WHERE code = ?', code)
  return row?.payload || null
}

export async function deleteLiveRoom(code) {
  await db.run('DELETE FROM live_rooms WHERE code = ?', code)
}
