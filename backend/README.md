# EduPortal Backend

A real Node.js + Express + SQLite backend for EduPortal, replacing the
localStorage-only prototype with actual authentication (bcrypt + JWT) and a
proper relational database.

## Why this stack

- **Express** — matches the JS you already know, minimal boilerplate.
- **SQLite (better-sqlite3)** — a single file database, zero setup, perfect
  for getting a real backend running fast and for a pilot with a handful of
  schools. It is genuinely production-capable for read-heavy apps up to
  moderate traffic. If this scales to *all* schools in the UAE, migrate to
  PostgreSQL later — the SQL in `src/db.js` and the route files is close
  enough to Postgres that the migration is mostly mechanical, not a rewrite.
- **bcrypt + JWT** — industry-standard password hashing and stateless auth
  tokens. This is what "real MFA-ready authentication" sits on top of later.

## Architecture note: what's relational vs. JSON

Users, subjects, enrollments, attendance, and grades are proper relational
tables — this is what lets you actually query "average grade per student"
or "attendance rate per subject" efficiently, and it's what any real
admin/reporting dashboard will need.

Quiz questions, lockouts, submissions, homework, and materials are stored
as JSON blob columns on the `subjects` table. This is a deliberate
trade-off: those structures are deeply nested and mirror your existing
frontend shape closely, so keeping them as JSON avoids a huge migration
effort right now while still being 100% real, persisted, server-side data
— not localStorage. If this becomes a large-scale product, those blobs are
the next things to normalize into their own tables (`quiz_questions`,
`quiz_submissions`, etc.) for better querying and to support per-question
analytics ministries often want in ed-tech RFPs.

## Running it

```bash
cd eduportal-backend
cp .env.example .env    # then edit JWT_SECRET to a long random string
npm install
npm start                # or: npm run dev  (auto-restarts on file changes)
```

Server runs on `http://localhost:4000` by default. Health check:
`GET /api/health`.

The database is a single file, `eduportal.db`, created automatically on
first run — delete it to reset all data during development.

## API Reference

All authenticated routes require header: `Authorization: Bearer <token>`

### Auth
| Method | Route | Body | Notes |
|---|---|---|---|
| POST | `/api/auth/signup/student` | `name, email, password, level?, schoolType?` | |
| POST | `/api/auth/signup/teacher` | `name, email, password, department?` | |
| POST | `/api/auth/login` | `email, password, role?` | `role` optional guard |
| GET | `/api/auth/me` | — | current user |
| PATCH | `/api/auth/me` | `name?, email?, department?` | edit profile |
| POST | `/api/auth/me/change-password` | `currentPassword, newPassword` | |

### Subjects
| Method | Route | Role | Notes |
|---|---|---|---|
| POST | `/api/subjects` | teacher | `name, sections[], schedule[]` |
| GET | `/api/subjects/mine` | teacher | subjects you teach |
| GET | `/api/subjects/enrolled` | student | subjects you're in |
| GET | `/api/subjects/:code` | any | |
| POST | `/api/subjects/:code/join` | student | `section?` |
| DELETE | `/api/subjects/:code/leave` | student | |
| GET | `/api/subjects/:code/roster` | teacher (owner) | enrolled students |
| PATCH | `/api/subjects/:code/content` | teacher (owner) | `materials?, quizzes?, homework?` (whole-array replace) |

### Attendance / Grades / Promotion
| Method | Route | Role |
|---|---|---|
| POST | `/api/subjects/:code/attendance` | teacher — `{studentId, status}` |
| POST | `/api/subjects/:code/grades` | teacher — `{studentId, label, score}` |
| GET | `/api/students/:id/summary` | self or teacher |
| GET | `/api/students/:id/history` | self or teacher |
| POST | `/api/students/:id/promote` | teacher |

### Events
| Method | Route | Role |
|---|---|---|
| POST | `/api/events` | teacher — `{title, type, date, subjectCode?}` |
| DELETE | `/api/events/:id` | teacher (author) |
| GET | `/api/events` | any — auto-scoped to what you can see |

## Wiring up the existing frontend

Your `app.js` currently reads/writes `localStorage` directly. The cleanest
migration is to keep every function's *name and return shape* the same,
but swap the body to call `fetch()` against this API and store the JWT
instead of a raw user id. Example for one function:

```js
// Before (localStorage):
function loginUser(role, email, password) {
  const user = getUsers().find(u => u.role === role && u.email === email && u.password === password);
  if (user) setCurrentUserId(user.id);
  return user || null;
}

// After (real API):
async function loginUser(role, email, password) {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, role })
  });
  if (!res.ok) return null;
  const { token, user } = await res.json();
  localStorage.setItem('sp_token', token);   // only the token lives client-side now
  setCurrentUserId(user.id);
  return user;
}
```

Every other data function (`getSubjects`, `recordAttendance`,
`computeStudentOverallGrade`, `addEvent`, etc.) follows the same pattern:
becomes `async`, calls the matching endpoint above with the stored token,
and every caller in the HTML files needs `await` added. This is a
mechanical but real piece of work — happy to go through each HTML page
with you and do this migration file by file when you're ready.

## Deployment plan (for when you're ready to go live)

**Stage 1 — Pilot (a handful of schools, low cost)**
- Host: [Railway](https://railway.app) or [Render](https://render.com) —
  both deploy a Node app from a GitHub repo in minutes, free/cheap tiers
  exist, and both support a persistent disk for the SQLite file.
- Domain: buy a `.ae` or `.com` domain (e.g. via GoDaddy or a UAE
  registrar), point its DNS `A`/`CNAME` record at the host.
- HTTPS: automatic on both Railway and Render.
- Cost: roughly $5–$20/month at this stage.

**Stage 2 — Multi-school production**
- Migrate SQLite → PostgreSQL (managed, e.g. Railway/Render/Supabase
  Postgres, or AWS RDS if going through a UAE cloud region for data
  residency — ministries often require data to stay within UAE borders,
  which matters a lot for a government pitch).
- Move file storage for materials (PDFs, slides) off base64-in-DB to
  proper object storage (AWS S3 or Cloudflare R2) once volume grows.
- Add rate limiting, request logging, and automated backups.
- Cost: roughly $50–$300/month depending on scale.

**Stage 3 — National/government scale**
- This is genuinely an infrastructure conversation to have *with* the
  ministry's IT team, not something to pre-build alone — government
  deployments usually require hosting within an approved UAE data center
  (e.g. AWS Middle East (UAE) region, Azure UAE regions, or G42/Core42
  infrastructure), a security audit, and compliance sign-off.
- Realistic cost: this is where it stops being a "hosting bill" and
  becomes a proper infrastructure budget line — the earlier pricing
  conversation we had about the deal itself is the more relevant number
  here, not a monthly hosting fee.

**What to actually deploy for the ministry demo:** Stage 1 is enough — a
live, real domain, real login, real database. That's what turns "a
prototype" into "a working product they can log into" for the pitch.
