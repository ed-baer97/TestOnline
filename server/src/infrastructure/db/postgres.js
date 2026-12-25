import pg from 'pg'
import { config } from '../config.js'

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      login TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS users_login_lower ON users (lower(login))',
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'host'`,
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS region_id TEXT',
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS organization_id TEXT',
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS display_name TEXT',
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS class_id TEXT',
  `CREATE TABLE IF NOT EXISTS regions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  `CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      region_id TEXT NOT NULL,
      name TEXT NOT NULL,
      grades_1_4 INTEGER NOT NULL DEFAULT 0,
      grades_5_9 INTEGER NOT NULL DEFAULT 0,
      grades_10_11 INTEGER NOT NULL DEFAULT 0,
      students INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
  `CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  `CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      organization_id TEXT NOT NULL,
      band TEXT NOT NULL,
      grade INTEGER,
      track_id TEXT,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`,
  'CREATE INDEX IF NOT EXISTS organizations_region ON organizations (region_id)',
  'CREATE INDEX IF NOT EXISTS classes_org ON classes (organization_id)',
  'CREATE INDEX IF NOT EXISTS tracks_org ON tracks (organization_id)',
  'CREATE INDEX IF NOT EXISTS users_org_role ON users (organization_id, role)',
  `CREATE TABLE IF NOT EXISTS lessons (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      seed_key TEXT,
      grades_1_4 INTEGER NOT NULL DEFAULT 0,
      grades_5_9 INTEGER NOT NULL DEFAULT 0,
      grades_10_11 INTEGER NOT NULL DEFAULT 0,
      students INTEGER NOT NULL DEFAULT 0,
      slides TEXT NOT NULL,
      questions TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS lessons_seed_key ON lessons (seed_key) WHERE seed_key IS NOT NULL',
  `CREATE TABLE IF NOT EXISTS lesson_sections (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      band TEXT,
      grades_1_4 INTEGER NOT NULL DEFAULT 0,
      grades_5_9 INTEGER NOT NULL DEFAULT 0,
      grades_10_11 INTEGER NOT NULL DEFAULT 0,
      students INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS grades_1_4 INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS grades_5_9 INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS grades_10_11 INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS students INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS name_kk TEXT',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS band TEXT',
  `CREATE TABLE IF NOT EXISTS lesson_section_lessons (
      section_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL PRIMARY KEY,
      sort_order INTEGER NOT NULL DEFAULT 0
    )`,
  'CREATE INDEX IF NOT EXISTS lesson_section_lessons_section ON lesson_section_lessons (section_id)',
  `CREATE TABLE IF NOT EXISTS lesson_files (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      mime TEXT NOT NULL,
      data_base64 TEXT NOT NULL DEFAULT ''
    )`,
  'CREATE INDEX IF NOT EXISTS lesson_files_lesson ON lesson_files (lesson_id)',
  `ALTER TABLE lesson_files ALTER COLUMN data_base64 SET DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS lesson_attempts (
      id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      finished_at TEXT NOT NULL
    )`,
  'CREATE INDEX IF NOT EXISTS lesson_attempts_user ON lesson_attempts (lesson_id, user_id)',
  'CREATE INDEX IF NOT EXISTS lesson_attempts_by_user ON lesson_attempts (user_id, lesson_id)',
  'ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS answers TEXT',
  'CREATE INDEX IF NOT EXISTS users_class ON users (class_id)',
  `ALTER TABLE lessons ADD COLUMN IF NOT EXISTS format TEXT NOT NULL DEFAULT 'slides'`,
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS video_mime TEXT',
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS video_name TEXT',
  `CREATE TABLE IF NOT EXISTS quizzes (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT NOT NULL,
      questions TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  `ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'ru'`,
  `CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      quiz_id TEXT,
      quiz_title TEXT NOT NULL,
      code TEXT NOT NULL,
      players TEXT NOT NULL,
      started_at TEXT,
      finished_at TEXT NOT NULL
    )`,
  `ALTER TABLE results ADD COLUMN IF NOT EXISTS access TEXT NOT NULL DEFAULT 'public'`,
  'ALTER TABLE results ADD COLUMN IF NOT EXISTS organization_id TEXT',
  'ALTER TABLE results ADD COLUMN IF NOT EXISTS class_id TEXT',
  'ALTER TABLE results ADD COLUMN IF NOT EXISTS band TEXT',
  `CREATE TABLE IF NOT EXISTS live_rooms (
      code TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  'ALTER TABLE regions ADD COLUMN IF NOT EXISTS name_kk TEXT',
  'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS name_kk TEXT',
  'ALTER TABLE organizations ADD COLUMN IF NOT EXISTS district_id TEXT',
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS title_kk TEXT',
  `ALTER TABLE lessons ADD COLUMN IF NOT EXISTS slides_kk TEXT NOT NULL DEFAULT '[]'`,
  `ALTER TABLE lessons ADD COLUMN IF NOT EXISTS questions_kk TEXT NOT NULL DEFAULT '[]'`,
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS video_mime_kk TEXT',
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS video_name_kk TEXT',
  `ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS lang TEXT NOT NULL DEFAULT 'ru'`,
  `CREATE TABLE IF NOT EXISTS districts (
      id TEXT PRIMARY KEY,
      region_id TEXT NOT NULL,
      name TEXT NOT NULL,
      name_kk TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    )`,
  'CREATE INDEX IF NOT EXISTS districts_region ON districts (region_id)',
  `CREATE TABLE IF NOT EXISTS app_seeds (
      key TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )`,
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS sort_order INTEGER',
  `WITH ordered AS (
     SELECT l.id,
            ROW_NUMBER() OVER (
              PARTITION BY link.section_id
              ORDER BY COALESCE(link.sort_order, 0) ASC, l.created_at ASC, l.id ASC
            ) - 1 AS rn
     FROM lessons l
     LEFT JOIN lesson_section_lessons link ON link.lesson_id = l.id
   )
   UPDATE lessons AS l
   SET sort_order = ordered.rn
   FROM ordered
   WHERE l.id = ordered.id AND l.sort_order IS NULL`,
  'ALTER TABLE lessons ALTER COLUMN sort_order SET DEFAULT 0',
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT',
  'CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower ON users (lower(email)) WHERE email IS NOT NULL',
  "ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'",
  'CREATE INDEX IF NOT EXISTS users_role_status ON users (role, status)',
  'CREATE INDEX IF NOT EXISTS users_login_lower_pattern ON users (lower(login) text_pattern_ops)',
  'CREATE INDEX IF NOT EXISTS organizations_district ON organizations (district_id)',
  'CREATE INDEX IF NOT EXISTS quizzes_user_updated ON quizzes (user_id, updated_at DESC)',
  'CREATE INDEX IF NOT EXISTS results_user_finished ON results (user_id, finished_at DESC)',
  'CREATE INDEX IF NOT EXISTS results_quiz ON results (quiz_id)',
  'CREATE INDEX IF NOT EXISTS results_org_access ON results (organization_id, access)',
  'ALTER TABLE live_rooms ADD COLUMN IF NOT EXISTS class_id TEXT',
  'ALTER TABLE live_rooms ADD COLUMN IF NOT EXISTS status TEXT',
  'CREATE INDEX IF NOT EXISTS live_rooms_class_active ON live_rooms (class_id) WHERE class_id IS NOT NULL',
  'ALTER TABLE lesson_attempts ADD COLUMN IF NOT EXISTS answered_count INTEGER',
  `CREATE OR REPLACE FUNCTION safe_jsonb(input text) RETURNS jsonb
   LANGUAGE plpgsql AS $fn$
   BEGIN
     IF input IS NULL OR btrim(input) = '' THEN
       RETURN NULL;
     END IF;
     RETURN input::jsonb;
   EXCEPTION WHEN OTHERS THEN
     RETURN NULL;
   END;
   $fn$`,
  `UPDATE lesson_attempts AS la
     SET answered_count = sub.cnt
    FROM (
      SELECT id,
             CASE
               WHEN answers IS NULL OR answers NOT LIKE '[%' THEN total
               WHEN parsed IS NULL OR jsonb_typeof(parsed) <> 'array' THEN 0
               ELSE (
                 SELECT COUNT(*)::int
                   FROM jsonb_array_elements(parsed) AS elem
                  WHERE (elem->>'chosen') ~ '^[0-9]+$' AND (elem->>'chosen')::int >= 0
               )
             END AS cnt
        FROM (
          SELECT id, total, answers,
                 safe_jsonb(CASE WHEN answers LIKE '[%' THEN answers ELSE NULL END) AS parsed
            FROM lesson_attempts
           WHERE answered_count IS NULL
        ) raw
    ) sub
   WHERE la.id = sub.id`,
  'CREATE INDEX IF NOT EXISTS users_region_role ON users (region_id, role)',
  'ALTER TABLE lessons ADD COLUMN IF NOT EXISTS region_id TEXT',
  'CREATE INDEX IF NOT EXISTS lessons_region ON lessons (region_id)',
  'ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS region_id TEXT',
  'CREATE INDEX IF NOT EXISTS lesson_sections_region ON lesson_sections (region_id)',
  'CREATE INDEX IF NOT EXISTS lesson_sections_band_region ON lesson_sections (band, region_id, sort_order)',
  'ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS region_id TEXT',
  'CREATE INDEX IF NOT EXISTS quizzes_region ON quizzes (region_id)',
  `CREATE TABLE IF NOT EXISTS employee_groups (
      id TEXT PRIMARY KEY,
      region_id TEXT NOT NULL,
      name TEXT NOT NULL,
      name_kk TEXT,
      created_at TEXT NOT NULL
    )`,
  'CREATE INDEX IF NOT EXISTS employee_groups_region ON employee_groups (region_id)',
  'ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_group_id TEXT',
  "CREATE INDEX IF NOT EXISTS users_region_employee_group ON users (region_id, employee_group_id) WHERE role = 'employee'",
  "ALTER TABLE lessons ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'education'",
  'CREATE INDEX IF NOT EXISTS lessons_audience_region ON lessons (audience, region_id)',
  "ALTER TABLE lesson_sections ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'education'",
  'CREATE INDEX IF NOT EXISTS lesson_sections_audience_region ON lesson_sections (audience, region_id, sort_order)',
  "ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'education'",
  'CREATE INDEX IF NOT EXISTS quizzes_audience_region ON quizzes (audience, region_id)',
  'ALTER TABLE live_rooms ADD COLUMN IF NOT EXISTS region_id TEXT',
  'ALTER TABLE live_rooms ADD COLUMN IF NOT EXISTS employee_group_id TEXT',
  'CREATE INDEX IF NOT EXISTS live_rooms_region_active ON live_rooms (region_id) WHERE region_id IS NOT NULL',
  "ALTER TABLE results ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'education'",
  'ALTER TABLE results ADD COLUMN IF NOT EXISTS region_id TEXT',
  'ALTER TABLE results ADD COLUMN IF NOT EXISTS employee_group_id TEXT',
  'CREATE INDEX IF NOT EXISTS results_region_audience ON results (region_id, audience) WHERE region_id IS NOT NULL',
]

const SCHEMA_LOCK_KEY = 748291045

function toPg(sql) {
  let index = 0
  return sql.replace(/\?/g, () => `$${++index}`)
}

function wrapQueryable(client) {
  return {
    get: async (sql, ...params) => (await client.query(toPg(sql), params)).rows[0],
    all: async (sql, ...params) => (await client.query(toPg(sql), params)).rows,
    run: async (sql, ...params) => ({ changes: (await client.query(toPg(sql), params)).rowCount }),
  }
}

export async function openPostgres(postgresUrl) {
  const plain = config.pgSslDisabled || /localhost|127\.0\.0\.1/.test(postgresUrl)
  const ssl = plain ? false : (process.env.PG_SSL_NO_VERIFY === '1' ? { rejectUnauthorized: false } : true)
  const pool = new pg.Pool({
    connectionString: postgresUrl,
    max: config.pgPoolMax,
    ssl,
  })
  pool.on('error', (error) => {
    console.error('Postgres pool error', error)
  })
  const migrationClient = await pool.connect()
  try {
    await migrationClient.query('SELECT pg_advisory_lock($1)', [SCHEMA_LOCK_KEY])
    try {
      for (const statement of SCHEMA) await migrationClient.query(statement)
    } finally {
      await migrationClient.query('SELECT pg_advisory_unlock($1)', [SCHEMA_LOCK_KEY]).catch(() => {})
    }
  } finally {
    migrationClient.release()
  }
  return {
    ...wrapQueryable(pool),
    tx: async (fn) => {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(wrapQueryable(client))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {})
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}
