'use strict';
/* =========================================================
   EduPortal Backend — Database layer (Node's built-in SQLite)
   Using node:sqlite (built into Node.js 22.5+) instead of the
   better-sqlite3 package — this avoids native compilation
   entirely, so no Python/C++ build tools are needed on the
   machine running this. The API is nearly identical.
   ========================================================= */
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'eduportal.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK(role IN ('student','teacher','admin')),
  level         TEXT,               -- students: 'Grade 9' etc.
  school_type   TEXT,               -- students: 'government' | 'private'
  department    TEXT,               -- teachers
  outstanding_fees   INTEGER DEFAULT 0,
  community_hours    INTEGER DEFAULT 0,
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS subjects (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  teacher_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sections     TEXT NOT NULL DEFAULT '[]',   -- JSON array of section names
  schedule     TEXT NOT NULL DEFAULT '[]',   -- JSON array of {day, start, end}
  materials    TEXT NOT NULL DEFAULT '[]',   -- JSON array of {id,label,type,url}
  quizzes      TEXT NOT NULL DEFAULT '[]',   -- JSON array (questions/lockouts/submissions nested)
  homework     TEXT NOT NULL DEFAULT '[]',   -- JSON array
  created_at   INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  id          TEXT PRIMARY KEY,
  subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  student_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section     TEXT,
  joined_at   INTEGER NOT NULL,
  UNIQUE(subject_id, student_id)
);

CREATE TABLE IF NOT EXISTS attendance (
  id          TEXT PRIMARY KEY,
  subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  student_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL CHECK(status IN ('present','absent')),
  date        INTEGER NOT NULL,
  UNIQUE(subject_id, student_id, date)
);

CREATE TABLE IF NOT EXISTS grades (
  id          TEXT PRIMARY KEY,
  subject_id  TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  student_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  score       REAL NOT NULL,
  date        INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  type         TEXT NOT NULL DEFAULT 'general',
  date         TEXT NOT NULL,
  subject_id   TEXT REFERENCES subjects(id) ON DELETE CASCADE,
  author_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enroll_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enroll_subject ON enrollments(subject_id);
CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_student ON grades(student_id);
CREATE INDEX IF NOT EXISTS idx_events_subject ON events(subject_id);
`);

module.exports = db;
