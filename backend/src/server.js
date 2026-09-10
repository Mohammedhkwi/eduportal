'use strict';
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const subjectRoutes = require('./routes/subjects');
const recordRoutes = require('./routes/records');
const eventRoutes = require('./routes/events');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' })); // 5mb to allow base64 material uploads

app.get('/api/health', (req, res) => res.json({ ok: true, time: Date.now() }));

app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/events', eventRoutes);
app.use('/api', recordRoutes); // /api/subjects/:code/attendance, /api/students/:id/summary, etc.

// Central error handler — keeps stack traces out of API responses.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`EduPortal API listening on port ${PORT}`));

module.exports = app;
