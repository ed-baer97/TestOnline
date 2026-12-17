import { db } from '../infrastructure/db/index.js'

function mapResult(row) {
  return {
    id: row.id,
    quizId: row.quiz_id,
    title: row.quiz_title,
    code: row.code,
    players: JSON.parse(row.players),
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    access: row.access === 'private' ? 'private' : 'public',
  }
}

export async function insertResult({ id, userId, quizId, quizTitle, code, players, startedAt, finishedAt, access, organizationId, classId, band }) {
  const priv = access === 'private'
  await db.run(
    'INSERT INTO results (id, user_id, quiz_id, quiz_title, code, players, started_at, finished_at, access, organization_id, class_id, band) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    userId,
    quizId,
    quizTitle,
    code,
    JSON.stringify(players),
    startedAt,
    finishedAt,
    priv ? 'private' : 'public',
    priv ? organizationId || null : null,
    priv ? classId || null : null,
    priv ? band || null : null,
  )
}

export async function listResults(userId, quizId) {
  const sql = quizId
    ? 'SELECT id, quiz_id, quiz_title, code, players, started_at, finished_at, access FROM results WHERE user_id = ? AND quiz_id = ? ORDER BY finished_at DESC'
    : 'SELECT id, quiz_id, quiz_title, code, players, started_at, finished_at, access FROM results WHERE user_id = ? ORDER BY finished_at DESC'
  const rows = quizId ? await db.all(sql, userId, quizId) : await db.all(sql, userId)
  return rows.map(mapResult)
}

export async function listResultsByQuiz(quizId) {
  const rows = await db.all(
    'SELECT id, quiz_id, quiz_title, code, players, started_at, finished_at, access FROM results WHERE quiz_id = ? ORDER BY finished_at DESC',
    quizId,
  )
  return rows.map(mapResult)
}

export async function listResultsByQuizInRegion(quizId, regionId) {
  const rows = await db.all(
    `SELECT r.id, r.quiz_id, r.quiz_title, r.code, r.players, r.started_at, r.finished_at, r.access
       FROM results r
       JOIN organizations o ON o.id = r.organization_id
      WHERE r.quiz_id = ? AND o.region_id = ?
      ORDER BY r.finished_at DESC`,
    quizId,
    regionId,
  )
  return rows.map(mapResult)
}

export async function listRecentResults(userId) {
  const rows = await db.all('SELECT quiz_title, code, players, finished_at FROM results WHERE user_id = ? ORDER BY finished_at DESC LIMIT 8', userId)
  return rows.map((row) => ({
    title: row.quiz_title,
    code: row.code,
    players: JSON.parse(row.players),
    finishedAt: row.finished_at,
  }))
}

export async function claimOrphanResults(userId) {
  await db.run('UPDATE results SET user_id = ? WHERE user_id IS NULL', userId)
}
