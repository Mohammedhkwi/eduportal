'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const { uid, signToken, requireAuth } = require('../util');

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
  const { password_hash, ...rest } = u;
  return rest;
}

router.post('/signup/student', (req, res) => {
  const { name, email, password, level, schoolType } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const user = {
    id: uid('u'), name, email, password_hash: bcrypt.hashSync(password, 10),
    role: 'student', level: level || 'Grade 9', school_type: schoolType || 'government',
    department: null, outstanding_fees: 0, community_hours: 0, created_at: Date.now()
  };
  db.prepare(`INSERT INTO users (id,name,email,password_hash,role,level,school_type,department,outstanding_fees,community_hours,created_at)
              VALUES (@id,@name,@email,@password_hash,@role,@level,@school_type,@department,@outstanding_fees,@community_hours,@created_at)`).run(user);

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/signup/teacher', (req, res) => {
  const { name, email, password, department } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'name, email and password are required' });

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const user = {
    id: uid('u'), name, email, password_hash: bcrypt.hashSync(password, 10),
    role: 'teacher', level: null, school_type: null, department: department || null,
    outstanding_fees: 0, community_hours: 0, created_at: Date.now()
  };
  db.prepare(`INSERT INTO users (id,name,email,password_hash,role,level,school_type,department,outstanding_fees,community_hours,created_at)
              VALUES (@id,@name,@email,@password_hash,@role,@level,@school_type,@department,@outstanding_fees,@community_hours,@created_at)`).run(user);

  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password, role } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' });

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (role && user.role !== role) {
    return res.status(401).json({ error: 'This account is not registered as a ' + role });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(publicUser(user));
});

router.patch('/me', requireAuth, (req, res) => {
  const { name, email, department } = req.body || {};
  const fields = [], values = {};
  if (name) { fields.push('name = @name'); values.name = name; }
  if (email) { fields.push('email = @email'); values.email = email; }
  if (department !== undefined) { fields.push('department = @department'); values.department = department; }
  if (!fields.length) return res.status(400).json({ error: 'Nothing to update' });
  values.id = req.user.id;
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = @id`).run(values);
  res.json(publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)));
});

router.post('/me/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'currentPassword and newPassword are required' });
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(currentPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  res.json({ ok: true });
});

module.exports = router;
