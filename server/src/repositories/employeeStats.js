import { db } from '../infrastructure/db/index.js'

const ANSWER_JSON = `COALESCE(safe_jsonb(CASE WHEN a.answers LIKE '[%' THEN a.answers ELSE NULL END), '[]'::jsonb)`

export async function listRegionEmployees(regionId) {
  return db.all(
    `SELECT id, display_name, login, employee_group_id
       FROM users
      WHERE role = 'employee' AND region_id = ?`,
    regionId,
  )
}

export async function listEmployeeLessonsForStats(regionId) {
  return db.all(
    `SELECT id, title, title_kk, format, region_id, grades_1_4, grades_5_9, grades_10_11, students, questions, questions_kk
       FROM lessons
      WHERE COALESCE(audience, 'education') = 'employees'
        AND (region_id IS NULL OR region_id = ?)
      ORDER BY COALESCE(sort_order, 0) ASC, created_at ASC, id ASC`,
    regionId,
  )
}

export async function aggregateEmployeeUserStats(regionId) {
  return db.all(
    `SELECT a.user_id,
            COUNT(a.id)::int AS attempts,
            MAX(a.finished_at) AS last_at
       FROM lesson_attempts a
       JOIN users u ON u.id = a.user_id
       JOIN lessons l ON l.id = a.lesson_id
      WHERE u.role = 'employee'
        AND u.region_id = ?
        AND COALESCE(l.audience, 'education') = 'employees'
      GROUP BY a.user_id`,
    regionId,
  )
}

export async function aggregateEmployeeLessonStats(regionId) {
  return db.all(
    `SELECT a.lesson_id,
            COUNT(a.id)::int AS attempts,
            COUNT(DISTINCT a.user_id)::int AS learners
       FROM lesson_attempts a
       JOIN users u ON u.id = a.user_id
       JOIN lessons l ON l.id = a.lesson_id
      WHERE u.role = 'employee'
        AND u.region_id = ?
        AND COALESCE(l.audience, 'education') = 'employees'
      GROUP BY a.lesson_id`,
    regionId,
  )
}

export async function aggregateEmployeeLessonAnswerChoices(regionId) {
  return db.all(
    `SELECT a.user_id,
            a.lesson_id,
            a.lang,
            elem->>'questionId' AS question_id,
            (elem->>'chosen')::int AS chosen,
            COUNT(*)::int AS cnt
       FROM lesson_attempts a
       JOIN users u ON u.id = a.user_id
       JOIN lessons l ON l.id = a.lesson_id
       CROSS JOIN LATERAL jsonb_array_elements(${ANSWER_JSON}) AS elem
      WHERE u.role = 'employee'
        AND u.region_id = ?
        AND COALESCE(l.audience, 'education') = 'employees'
        AND (elem->>'chosen') ~ '^[0-9]+$'
        AND (elem->>'chosen')::int >= 0
      GROUP BY a.user_id, a.lesson_id, a.lang, elem->>'questionId', (elem->>'chosen')::int`,
    regionId,
  )
}

export async function listRegionEmployeeQuizzes(regionId) {
  return db.all(
    `SELECT q.id, q.title, q.questions, q.region_id
       FROM quizzes q
      WHERE COALESCE(q.audience, 'education') = 'employees'
        AND (q.region_id IS NULL OR q.region_id = ?)
      ORDER BY q.updated_at DESC`,
    regionId,
  )
}

export async function listRegionEmployeeQuizResults(regionId) {
  return db.all(
    `SELECT quiz_id, quiz_title, players, started_at, finished_at, employee_group_id
       FROM results
      WHERE COALESCE(audience, 'education') = 'employees'
        AND region_id = ?
      ORDER BY finished_at DESC`,
    regionId,
  )
}
