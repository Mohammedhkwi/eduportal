'use strict';
const express = require('express');
const db = require('../db');
const { uid, requireAuth, requireRole } = require('../util');

const router = express.Router();

// Teacher creates a school-wide (no subjectCode) or subject-scoped event.
router.post('/', requireAuth, requireRole('teacher'), (req, res) => {
  const { title, type, date, subjectCode } = req.body || {};
  if (!title || !date) return res.status(400).json({ error: 'title and date are required' });

  let subjectId = null;
  if (subjectCode) {
    const subject = db.prepare('SELECT * FROM subjects WHERE code = ?').get(subjectCode);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });
    if (subject.teacher_id !== req.user.id) return res.status(403).json({ error: 'Not your subject' });
    subjectId = subject.id;
  }

  const row = { id: uid('e'), title, type: type || 'general', date, subject_id: subjectId, author_id: req.user.id, created_at: Date.now() };
  db.prepare(`INSERT INTO events (id,title,type,date,subject_id,author_id,created_at)
              VALUES (@id,@title,@type,@date,@subject_id,@author_id,@created_at)`).run(row);
  res.status(201).json(row);
});

router.delete('/:id', requireAuth, requireRole('teacher'), (req, res) => {
  const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (event.author_id !== req.user.id) return res.status(403).json({ error: 'Not your event' });
  db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Events visible to the logged-in user: school-wide, plus anything tied to a
// subject they teach (teacher) or are enrolled in (student).
router.get('/', requireAuth, (req, res) => {
  let subjectIds;
  if (req.user.role === 'teacher') {
    subjectIds = db.prepare('SELECT id FROM subjects WHERE teacher_id = ?').all(req.user.id).map(r => r.id);
  } else {
    subjectIds = db.prepare('SELECT subject_id as id FROM enrollments WHERE student_id = ?').all(req.user.id).map(r => r.id);
  }
  const placeholders = subjectIds.map(() => '?').join(',');
  const query = subjectIds.length
    ? `SELECT * FROM events WHERE subject_id IS NULL OR author_id = ? OR subject_id IN (${placeholders}) ORDER BY date ASC`
    : `SELECT * FROM events WHERE subject_id IS NULL OR author_id = ? ORDER BY date ASC`;
  const rows = db.prepare(query).all(req.user.id, ...subjectIds);
  res.json(rows);
});

module.exports = router;
