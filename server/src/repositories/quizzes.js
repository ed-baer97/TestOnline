import { db } from '../infrastructure/db/index.js'
import { count } from './sql.js'

function quizLang(value) {
  return value === 'kk' ? 'kk' : 'ru'
}

function mapQuiz(row) {
  return {
    id: row.id,
    userId: row.user_id,
    ownerRole: row.owner_role || null,
    regionId: row.region_id || null,
    regionName: row.region_name || null,
    regionNameKk: row.region_name_kk || '',
    ...(row.audience === 'employees' ? { audience: 'employees' } : {}),
    title: row.title,
    lang: quizLang(row.lang),
    questions: JSON.parse(row.questions),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function insertQuiz({ id, userId, regionId = null, audience = 'education', title, questions, lang = 'ru', createdAt, updatedAt }) {
  await db.run(
    'INSERT INTO quizzes (id, user_id, region_id, audience, title, questions, lang, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id,
    userId,
    regionId || null,
    audience === 'employees' ? 'employees' : 'education',
    title,
    JSON.stringify(questions),
    quizLang(lang),
    createdAt,
    updatedAt,
  )
}

function quizSummary(row) {
  return {
    id: row.id,
    title: row.title,
    lang: quizLang(row.lang),
    regionId: row.region_id || null,
    regionName: row.region_name || null,
    regionNameKk: row.region_name_kk || '',
    ...(row.audience === 'employees' ? { audience: 'employees' } : {}),
    questionCount: row.question_count != null ? Number(row.question_count) : JSON.parse(row.questions || '[]').length,
    updatedAt: row.updated_at,
  }
}

export async function listQuizSummaries(userId) {
  const rows = await db.all(
    `SELECT id, title, lang, region_id, audience, updated_at,
            CASE WHEN questions LIKE '[%' THEN jsonb_array_length(questions::jsonb) ELSE 0 END AS question_count
       FROM quizzes WHERE user_id = ? AND region_id IS NULL AND COALESCE(audience, 'education') = 'education' ORDER BY updated_at DESC`,
    userId,
  )
  return rows.map(quizSummary)
}

export async function listSuperQuizSummaries(audience = 'education') {
  const aud = audience === 'employees' ? 'employees' : 'education'
  const rows = await db.all(
    `SELECT q.id, q.title, q.lang, q.region_id, q.audience, q.updated_at,
            r.name AS region_name, r.name_kk AS region_name_kk,
            CASE WHEN q.questions LIKE '[%' THEN jsonb_array_length(q.questions::jsonb) ELSE 0 END AS question_count
     FROM quizzes q
     LEFT JOIN users u ON u.id = q.user_id
     LEFT JOIN regions r ON r.id = q.region_id
     WHERE COALESCE(q.audience, 'education') = ?
       AND (u.role = 'super' OR q.region_id IS NOT NULL)
     ORDER BY q.updated_at DESC`,
    aud,
  )
  return rows.map(quizSummary)
}

export async function listRegionQuizSummaries(regionId, audience = 'education') {
  const aud = audience === 'employees' ? 'employees' : 'education'
  const rows = await db.all(
    `SELECT q.id, q.title, q.lang, q.region_id, q.audience, q.updated_at,
            r.name AS region_name, r.name_kk AS region_name_kk,
            CASE WHEN q.questions LIKE '[%' THEN jsonb_array_length(q.questions::jsonb) ELSE 0 END AS question_count
     FROM quizzes q
     LEFT JOIN users u ON u.id = q.user_id
     LEFT JOIN regions r ON r.id = q.region_id
     WHERE COALESCE(q.audience, 'education') = ?
       AND ((u.role = 'super' AND q.region_id IS NULL) OR q.region_id = ?)
     ORDER BY q.updated_at DESC`,
    aud,
    regionId,
  )
  return rows.map(quizSummary)
}

export async function findSuperQuiz(id) {
  const row = await db.get(
    `SELECT q.*, u.role AS owner_role, r.name AS region_name, r.name_kk AS region_name_kk
     FROM quizzes q
     JOIN users u ON u.id = q.user_id
     LEFT JOIN regions r ON r.id = q.region_id
     WHERE q.id = ? AND u.role = 'super' AND COALESCE(q.audience, 'education') = 'education'`,
    id,
  )
  return row ? mapQuiz(row) : null
}

export async function findLaunchQuizForRegion(id, regionId, audience = 'education') {
  const row = audience === null
    ? await db.get(
        `SELECT q.*, u.role AS owner_role, r.name AS region_name, r.name_kk AS region_name_kk
         FROM quizzes q
         LEFT JOIN users u ON u.id = q.user_id
         LEFT JOIN regions r ON r.id = q.region_id
         WHERE q.id = ? AND ((u.role = 'super' AND q.region_id IS NULL) OR q.region_id = ?)`,
        id,
        regionId,
      )
    : await db.get(
        `SELECT q.*, u.role AS owner_role, r.name AS region_name, r.name_kk AS region_name_kk
         FROM quizzes q
         LEFT JOIN users u ON u.id = q.user_id
         LEFT JOIN regions r ON r.id = q.region_id
         WHERE q.id = ? AND COALESCE(q.audience, 'education') = ? AND ((u.role = 'super' AND q.region_id IS NULL) OR q.region_id = ?)`,
        id,
        audience === 'employees' ? 'employees' : 'education',
        regionId,
      )
  return row ? mapQuiz(row) : null
}

export async function findQuizById(id) {
  const row = await db.get(
    `SELECT q.*, u.role AS owner_role, r.name AS region_name, r.name_kk AS region_name_kk
     FROM quizzes q
     LEFT JOIN users u ON u.id = q.user_id
     LEFT JOIN regions r ON r.id = q.region_id
     WHERE q.id = ?`,
    id,
  )
  return row ? mapQuiz(row) : null
}

export async function findQuiz(id, userId) {
  const row = await db.get(
    `SELECT q.*, u.role AS owner_role, r.name AS region_name, r.name_kk AS region_name_kk
     FROM quizzes q
     LEFT JOIN users u ON u.id = q.user_id
     LEFT JOIN regions r ON r.id = q.region_id
     WHERE q.id = ? AND q.user_id = ?`,
    id,
    userId,
  )
  return row ? mapQuiz(row) : null
}

export async function updateQuiz(id, userId, { title, questions, updatedAt }) {
  const result = await db.run(
    'UPDATE quizzes SET title = ?, questions = ?, updated_at = ? WHERE id = ? AND user_id = ?',
    title,
    JSON.stringify(questions),
    updatedAt,
    id,
    userId,
  )
  return result.changes
}

export async function updateQuizById(id, { title, questions, updatedAt }) {
  const result = await db.run(
    'UPDATE quizzes SET title = ?, questions = ?, updated_at = ? WHERE id = ?',
    title,
    JSON.stringify(questions),
    updatedAt,
    id,
  )
  return result.changes
}

export async function deleteQuiz(id, userId) {
  const result = await db.run('DELETE FROM quizzes WHERE id = ? AND user_id = ?', id, userId)
  return result.changes
}

export async function deleteQuizById(id) {
  const result = await db.run('DELETE FROM quizzes WHERE id = ?', id)
  return result.changes
}

export async function countQuizzes(userId) {
  const row = await db.get('SELECT COUNT(*) AS n FROM quizzes WHERE user_id = ?', userId)
  return Number(row.n)
}

export async function countQuizzesInRegion(regionId) {
  return count('SELECT COUNT(*) AS n FROM quizzes WHERE region_id = ?', regionId)
}

export async function deleteHostQuizzes(userId) {
  await db.run('DELETE FROM quizzes WHERE user_id = ? AND region_id IS NULL', userId)
}

export async function claimOrphanQuizzes(userId) {
  await db.run('UPDATE quizzes SET user_id = ? WHERE user_id IS NULL', userId)
}
