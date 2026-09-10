'use strict';

/* =========================================================
   EduPortal — app.js
   Backend authentication + frontend helpers
   ========================================================= */

/* ---------------------------------------------------------
   1. API + STORAGE
--------------------------------------------------------- */

const API_BASE = 'https://eduportal-api.onrender.com/api';

const DB = {
  USERS: 'sp_users',
  SUBJECTS: 'sp_subjects',
  ANNOUNCEMENTS: 'sp_announcements',
  EVENTS: 'sp_events',
  CURRENT: 'sp_current_user',
  THEME: 'sp_theme',
  LANG: 'sp_lang'
};


/* ---------------------------------------------------------
   GENERAL HELPERS
--------------------------------------------------------- */

function uid(prefix) {
  return (
    (prefix || 'id') +
    '_' +
    Math.random().toString(36).slice(2, 9) +
    Date.now().toString(36)
  );
}

function getData(key, fallback) {
  try {
    const raw = localStorage.getItem(key);

    return raw
      ? JSON.parse(raw)
      : fallback;

  } catch (e) {
    console.warn(
      'Storage read failed for',
      key,
      e
    );

    return fallback;
  }
}

function setData(key, value) {
  localStorage.setItem(
    key,
    JSON.stringify(value)
  );
}


/* ---------------------------------------------------------
   LOCAL DATA
   These remain local until the rest of the portal is moved
   to the backend.
--------------------------------------------------------- */

function getUsers() {
  return getData(
    DB.USERS,
    []
  );
}

function saveUsers(list) {
  setData(
    DB.USERS,
    list
  );
}

function getSubjects() {
  return getData(
    DB.SUBJECTS,
    []
  );
}

function saveSubjects(list) {
  setData(
    DB.SUBJECTS,
    list
  );
}

function getAnnouncements() {
  return getData(
    DB.ANNOUNCEMENTS,
    []
  );
}

function saveAnnouncements(list) {
  setData(
    DB.ANNOUNCEMENTS,
    list
  );
}

function getEvents() {
  return getData(DB.EVENTS, []);
}

function saveEvents(list) {
  setData(DB.EVENTS, list);
}


/* =========================================================
   2. AUTH TOKEN + CURRENT USER
========================================================= */

function getToken() {
  return localStorage.getItem(
    'sp_token'
  );
}

function setToken(token) {
  localStorage.setItem(
    'sp_token',
    token
  );
}

function clearToken() {
  localStorage.removeItem(
    'sp_token'
  );
}

function getCurrentUserId() {
  return localStorage.getItem(
    DB.CURRENT
  );
}

function setCurrentUserId(id) {
  localStorage.setItem(
    DB.CURRENT,
    id
  );
}

function clearCurrentUser() {
  localStorage.removeItem(
    DB.CURRENT
  );

  localStorage.removeItem(
    'sp_user'
  );

  clearToken();
}


/* ---------------------------------------------------------
   NORMALIZE BACKEND USER
--------------------------------------------------------- */

function normalizeUser(user) {
  if (!user) {
    return null;
  }

  return Object.assign(
    {},
    user,
    {
      schoolType:
        user.schoolType !== undefined
          ? user.schoolType
          : user.school_type,

      outstandingFees:
        user.outstandingFees !== undefined
          ? user.outstandingFees
          : Number(
              user.outstanding_fees || 0
            ),

      communityHours:
        user.communityHours !== undefined
          ? user.communityHours
          : Number(
              user.community_hours || 0
            ),

      pendingGrading:
        user.pendingGrading !== undefined
          ? user.pendingGrading
          : 0
    }
  );
}

function getCurrentUser() {
  try {
    const cached =
      localStorage.getItem(
        'sp_user'
      );

    if (!cached) {
      return null;
    }

    return normalizeUser(
      JSON.parse(cached)
    );

  } catch (e) {
    return null;
  }
}

function cacheCurrentUser(user) {
  const normalized =
    normalizeUser(user);

  if (!normalized) {
    return;
  }

  localStorage.setItem(
    'sp_user',
    JSON.stringify(normalized)
  );

  setCurrentUserId(
    normalized.id
  );
}


/* =========================================================
   3. API HELPER
========================================================= */

async function apiFetch(path, options) {
  const opts =
    Object.assign(
      {
        headers: {}
      },
      options || {}
    );

  opts.headers =
    Object.assign(
      {
        'Content-Type':
          'application/json'
      },
      opts.headers || {}
    );

  const token =
    getToken();

  if (token) {
    opts.headers.Authorization =
      'Bearer ' + token;
  }

  let res;

  try {
    res = await fetch(
      API_BASE + path,
      opts
    );

  } catch (error) {
    throw new Error(
      'Cannot connect to the EduPortal server. Make sure the backend is running on port 4000.'
    );
  }

  let body = null;

  try {
    body =
      await res.json();
  } catch (_) {}

  if (!res.ok) {
    const err =
      new Error(
        body &&
        body.error
          ? body.error
          : (
              'Request failed (' +
              res.status +
              ')'
            )
      );

    err.status =
      res.status;

    err.body =
      body;

    throw err;
  }

  return body;
}


/* =========================================================
   3B. SUBJECT API + LOCAL CACHE
========================================================= */

function normalizeSubject(subject) {
  if (!subject) return null;

  return Object.assign({}, subject, {
    teacherId:
      subject.teacherId !== undefined
        ? subject.teacherId
        : subject.teacher_id,

    teacherName:
      subject.teacherName ||
      subject.teacher_name ||
      '',

    level:
      subject.level || '',

    track:
      subject.track || '',

    description:
      subject.description || '',

    section:
      subject.section !== undefined
        ? subject.section
        : (
            subject.mySection ||
            subject.my_section ||
            null
          ),

    sections:
      Array.isArray(subject.sections)
        ? subject.sections
        : [],

    schedule:
      Array.isArray(subject.schedule)
        ? subject.schedule
        : [],

    materials:
      Array.isArray(subject.materials)
        ? subject.materials
        : [],

    syllabus:
      Array.isArray(subject.syllabus)
        ? subject.syllabus
        : [],

    textbook:
      Array.isArray(subject.textbook)
        ? subject.textbook
        : [],

    slides:
      Array.isArray(subject.slides)
        ? subject.slides
        : [],

    quizzes:
      Array.isArray(subject.quizzes)
        ? subject.quizzes
        : [],

    homework:
      Array.isArray(subject.homework)
        ? subject.homework
        : [],

    students:
      Array.isArray(subject.students)
        ? subject.students
        : [],

    createdAt:
      subject.createdAt !== undefined
        ? subject.createdAt
        : subject.created_at
  });
}

function cacheSubjects(list) {
  const normalized =
    (Array.isArray(list) ? list : [])
      .map(normalizeSubject)
      .filter(Boolean);

  saveSubjects(normalized);

  return normalized;
}

function upsertSubjectCache(subject) {
  const normalized =
    normalizeSubject(subject);

  if (
    !normalized ||
    !normalized.code
  ) {
    return normalized;
  }

  const subjects =
    getSubjects();

  const index =
    subjects.findIndex(
      function (item) {
        return (
          item.code ===
          normalized.code
        );
      }
    );

  if (index === -1) {
    subjects.push(normalized);
  } else {
    subjects[index] =
      Object.assign(
        {},
        subjects[index],
        normalized
      );
  }

  saveSubjects(subjects);

  return normalized;
}

async function refreshSubjectsFromBackend() {
  const user =
    getCurrentUser();

  if (
    !user ||
    !getToken()
  ) {
    return [];
  }

  let list = [];

  if (
    user.role === 'teacher'
  ) {
    list =
      await apiFetch(
        '/subjects/mine'
      );
  }

  if (
    user.role === 'student'
  ) {
    list =
      await apiFetch(
        '/subjects/enrolled'
      );
  }

  return cacheSubjects(list);
}

async function getSubjectFromBackend(code) {
  const subject =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code)
    );

  return upsertSubjectCache(
    subject
  );
}

async function createSubjectBackend(data) {
  const subject =
    await apiFetch(
      '/subjects',
      {
        method: 'POST',
        body:
          JSON.stringify(
            data || {}
          )
      }
    );

  await refreshSubjectsFromBackend();

  return normalizeSubject(
    subject
  );
}

async function updateSubjectBackend(
  code,
  patch
) {
  const subject =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code),
      {
        method: 'PATCH',
        body:
          JSON.stringify(
            patch || {}
          )
      }
    );

  upsertSubjectCache(
    subject
  );

  return normalizeSubject(
    subject
  );
}

async function updateSubjectContentBackend(
  code,
  patch
) {
  const subject =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code) +
      '/content',
      {
        method: 'PATCH',
        body:
          JSON.stringify(
            patch || {}
          )
      }
    );

  upsertSubjectCache(
    subject
  );

  return normalizeSubject(
    subject
  );
}

async function deleteSubjectBackend(code) {
  const result =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code),
      {
        method: 'DELETE'
      }
    );

  await refreshSubjectsFromBackend();

  return result;
}

async function joinSubjectBackend(
  code,
  section
) {
  const result =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code) +
      '/join',
      {
        method: 'POST',
        body:
          JSON.stringify({
            section:
              section || null
          })
      }
    );

  await refreshSubjectsFromBackend();

  return result;
}

async function leaveSubjectBackend(code) {
  const result =
    await apiFetch(
      '/subjects/' +
      encodeURIComponent(code) +
      '/leave',
      {
        method: 'DELETE'
      }
    );

  await refreshSubjectsFromBackend();

  return result;
}

async function getSubjectRosterBackend(code) {
  return await apiFetch(
    '/subjects/' +
    encodeURIComponent(code) +
    '/roster'
  );
}


/* =========================================================
   4. AUTHENTICATION
========================================================= */

function emailTaken(email) {
  return false;
}


/* ---------------------------------------------------------
   REDIRECT
--------------------------------------------------------- */

function redirectForRole(role) {
  if (role === 'teacher') {
    window.location.href =
      'teacher-dashboard.html';

    return;
  }

  if (role === 'student') {
    window.location.href =
      'student-dashboard.html';

    return;
  }

  window.location.href =
    'index.html';
}


/* ---------------------------------------------------------
   STUDENT SIGNUP
--------------------------------------------------------- */

async function signupStudent(data) {
  const result =
    await apiFetch(
      '/auth/signup/student',
      {
        method: 'POST',

        body:
          JSON.stringify({
            name:
              data.name,

            email:
              data.email,

            password:
              data.password,

            level:
              data.level,

            schoolType:
              data.schoolType ||
              'government'
          })
      }
    );

  if (
    !result ||
    !result.token ||
    !result.user
  ) {
    throw new Error(
      'Invalid response from the server.'
    );
  }

  const user =
    normalizeUser(
      result.user
    );

  setToken(
    result.token
  );

  cacheCurrentUser(
    user
  );

  return user;
}


/* ---------------------------------------------------------
   TEACHER SIGNUP
--------------------------------------------------------- */

async function signupTeacher(data) {
  const result =
    await apiFetch(
      '/auth/signup/teacher',
      {
        method: 'POST',

        body:
          JSON.stringify({
            name:
              data.name,

            email:
              data.email,

            password:
              data.password,

            department:
              data.department || ''
          })
      }
    );

  if (
    !result ||
    !result.token ||
    !result.user
  ) {
    throw new Error(
      'Invalid response from the server.'
    );
  }

  const user =
    normalizeUser(
      result.user
    );

  setToken(
    result.token
  );

  cacheCurrentUser(
    user
  );

  return user;
}


/* ---------------------------------------------------------
   LOGIN
--------------------------------------------------------- */

async function loginUser(
  role,
  email,
  password
) {
  const result =
    await apiFetch(
      '/auth/login',
      {
        method: 'POST',

        body:
          JSON.stringify({
            email:
              email,

            password:
              password,

            role:
              role
          })
      }
    );

  if (
    !result ||
    !result.token ||
    !result.user
  ) {
    throw new Error(
      'Invalid response from the server.'
    );
  }

  const user =
    normalizeUser(
      result.user
    );

  setToken(
    result.token
  );

  cacheCurrentUser(
    user
  );

  return user;
}
/* ---------------------------------------------------------
   GET CURRENT USER FROM BACKEND
--------------------------------------------------------- */

async function refreshCurrentUser() {

  if (!getToken()) {
    return null;
  }


  try {

    const result =
      await apiFetch(
        '/auth/me'
      );


    const user =
      normalizeUser(
        result
      );


    cacheCurrentUser(
      user
    );


    return user;

  } catch (e) {

    clearCurrentUser();

    return null;
  }
}


/* ---------------------------------------------------------
   UPDATE PROFILE

   Backend:
   PATCH /api/auth/me
--------------------------------------------------------- */

async function updateProfileInfo(patch) {

  const result =
    await apiFetch(
      '/auth/me',
      {
        method:
          'PATCH',

        body:
          JSON.stringify(
            patch
          )
      }
    );


  const user =
    normalizeUser(
      result
    );


  cacheCurrentUser(
    user
  );


  return user;
}


/* ---------------------------------------------------------
   CHANGE PASSWORD

   Backend:
   POST /api/auth/me/change-password
--------------------------------------------------------- */

async function changePassword(
  currentPassword,
  newPassword
) {

  return await apiFetch(
    '/auth/me/change-password',
    {
      method:
        'POST',

      body:
        JSON.stringify({
          currentPassword:
            currentPassword,

          newPassword:
            newPassword
        })
    }
  );
}


/* ---------------------------------------------------------
   LOGOUT
--------------------------------------------------------- */

function logout() {

  clearCurrentUser();

  window.location.href =
    'index.html';
}


/* ---------------------------------------------------------
   PAGE AUTH CHECK
--------------------------------------------------------- */

function requireAuth(role) {

  const user =
    getCurrentUser();


  const token =
    getToken();


  if (
    !user ||
    !token ||
    user.role !== role
  ) {

    window.location.href =
      'index.html';

    return null;
  }


  return user;
}


/* =========================================================
   5. LEGACY LOCAL USER UPDATE
========================================================= */

function updateUser(
  userId,
  patch
) {

  const users =
    getUsers();


  const idx =
    users.findIndex(
      function (u) {
        return (
          u.id ===
          userId
        );
      }
    );


  /*
    If this is the currently logged-in backend user,
    update its cached copy too.
  */

  const current =
    getCurrentUser();


  if (
    current &&
    current.id === userId
  ) {

    const updatedCurrent =
      Object.assign(
        {},
        current,
        patch
      );


    cacheCurrentUser(
      updatedCurrent
    );
  }


  if (idx === -1) {

    return current &&
      current.id === userId

      ? getCurrentUser()

      : null;
  }


  users[idx] =
    Object.assign(
      {},
      users[idx],
      patch
    );


  saveUsers(
    users
  );


  return users[idx];
}


/* =========================================================
   6. ATTENDANCE
========================================================= */

function dateKey(ts) {
  return new Date(
    ts
  ).toDateString();
}


function recordAttendance(
  subjectCode,
  studentId,
  status
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (!subject) {
    return null;
  }


  if (!subject.attendance) {
    subject.attendance = {};
  }


  if (
    !subject.attendance[
      studentId
    ]
  ) {

    subject.attendance[
      studentId
    ] = [];
  }


  const today =
    dateKey(
      Date.now()
    );


  const existing =
    subject.attendance[
      studentId
    ].find(
      function (r) {

        return (
          dateKey(r.date) ===
          today
        );

      }
    );


  if (existing) {

    existing.status =
      status;

    existing.date =
      Date.now();

  } else {

    subject.attendance[
      studentId
    ].push({
      date:
        Date.now(),

      status:
        status
    });

  }


  saveSubjects(
    subjects
  );


  return subject;
}


function getSubjectAttendanceRecords(
  subject,
  studentId
) {

  const records =
    (
      subject.attendance &&
      subject.attendance[
        studentId
      ]
    ) || [];


  return records
    .slice()
    .sort(
      function (a, b) {
        return (
          b.date -
          a.date
        );
      }
    );
}


function computeStudentAttendance(
  studentId
) {

  const subjects =
    getSubjects()
      .filter(
        function (s) {

          return (
            Array.isArray(
              s.students
            ) &&
            s.students.indexOf(
              studentId
            ) !== -1
          );

        }
      );


  let present = 0;

  let absent = 0;


  subjects.forEach(
    function (s) {

      const records =
        (
          s.attendance &&
          s.attendance[
            studentId
          ]
        ) || [];


      records.forEach(
        function (r) {

          if (
            r.status ===
            'present'
          ) {

            present++;

          } else if (
            r.status ===
            'absent'
          ) {

            absent++;
          }

        }
      );

    }
  );


  const total =
    present +
    absent;


  return {

    present:
      present,

    absent:
      absent,

    total:
      total,

    percentage:
      total
        ? Math.round(
            (
              present /
              total
            ) *
            100
          )
        : null

  };
}
/* =========================================================
   7. GRADES
========================================================= */

function recordGrade(
  subjectCode,
  studentId,
  label,
  score
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (!subject) {
    return null;
  }


  if (!subject.gradebook) {
    subject.gradebook = {};
  }


  if (
    !subject.gradebook[
      studentId
    ]
  ) {

    subject.gradebook[
      studentId
    ] = [];
  }


  subject.gradebook[
    studentId
  ].push({
    id:
      uid('g'),

    label:
      label,

    score:
      score,

    date:
      Date.now()
  });


  saveSubjects(
    subjects
  );


  return subject;
}


function getSubjectGradeRecords(
  subject,
  studentId
) {

  const records =
    (
      subject.gradebook &&
      subject.gradebook[
        studentId
      ]
    ) || [];


  return records
    .slice()
    .sort(
      function (a, b) {
        return (
          b.date -
          a.date
        );
      }
    );
}


function computeStudentOverallGrade(
  studentId
) {

  const subjects =
    getSubjects()
      .filter(
        function (s) {

          return (
            Array.isArray(
              s.students
            ) &&
            s.students.indexOf(
              studentId
            ) !== -1
          );

        }
      );


  let sum = 0;

  let count = 0;


  subjects.forEach(
    function (s) {

      const records =
        (
          s.gradebook &&
          s.gradebook[
            studentId
          ]
        ) || [];


      records.forEach(
        function (r) {

          sum +=
            Number(
              r.score || 0
            );

          count++;

        }
      );

    }
  );


  return count > 0
    ? Math.round(
        sum /
        count
      )
    : null;
}


/* =========================================================
   8. MATERIALS
========================================================= */

function addMaterial(
  subjectCode,
  section,
  item
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (!subject) {
    return null;
  }


  if (!subject[section]) {
    subject[section] = [];
  }


  item.id =
    uid('m');


  subject[section]
    .push(item);


  saveSubjects(
    subjects
  );


  return subject;
}


function removeMaterial(
  subjectCode,
  section,
  itemId
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (
    !subject ||
    !subject[section]
  ) {

    return null;
  }


  subject[section] =
    subject[section]
      .filter(
        function (item) {

          return (
            item.id !==
            itemId
          );

        }
      );


  saveSubjects(
    subjects
  );


  return subject;
}


/* =========================================================
   9. QUIZ HELPERS
========================================================= */

function slugFromName(name) {

  const cleaned =
    String(
      name || ''
    )
      .replace(
        /[^a-zA-Z]/g,
        ''
      )
      .toUpperCase();


  return (
    cleaned.slice(
      0,
      5
    ) ||
    'SUBJ'
  );
}


function generateUniqueCodeAvoiding(
  subjectName,
  reservedCodes
) {

  const reserved =
    Array.isArray(
      reservedCodes
    )
      ? reservedCodes
      : [];


  let code;

  let attempts = 0;


  do {

    const prefix =
      slugFromName(
        subjectName
      );


    const number =
      Math.floor(
        100 +
        Math.random() * 900
      );


    code =
      prefix +
      '-' +
      number;


    attempts++;

  } while (
    reserved.indexOf(
      code
    ) !== -1 &&
    attempts < 100
  );


  return code;
}


function getQuizById(
  subject,
  quizId
) {

  if (
    !subject ||
    !Array.isArray(
      subject.quizzes
    )
  ) {

    return null;
  }


  return (
    subject.quizzes.find(
      function (quiz) {

        return (
          quiz.id ===
          quizId
        );

      }
    ) ||
    null
  );
}


function addQuiz(
  subjectCode,
  quiz
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (!subject) {
    return null;
  }


  if (
    !Array.isArray(
      subject.quizzes
    )
  ) {
    subject.quizzes = [];
  }


  const newQuiz =
    Object.assign(
      {
        id:
          uid('q'),

        title:
          'Untitled Quiz',

        questions:
          [],

        submissions:
          {},

        lockouts:
          {},

        createdAt:
          Date.now()
      },
      quiz || {}
    );


  if (
    !Array.isArray(
      newQuiz.questions
    )
  ) {
    newQuiz.questions = [];
  }


  if (
    !newQuiz.submissions
  ) {
    newQuiz.submissions = {};
  }


  if (
    !newQuiz.lockouts
  ) {
    newQuiz.lockouts = {};
  }


  subject.quizzes.push(
    newQuiz
  );


  saveSubjects(
    subjects
  );


  return newQuiz;
}


function removeQuiz(
  subjectCode,
  quizId
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (
    !subject ||
    !Array.isArray(
      subject.quizzes
    )
  ) {

    return null;
  }


  subject.quizzes =
    subject.quizzes.filter(
      function (quiz) {

        return (
          quiz.id !==
          quizId
        );

      }
    );


  saveSubjects(
    subjects
  );


  return subject;
}
/* =========================================================
   10. QUIZ / HOMEWORK QUESTIONS
========================================================= */

function addContentQuestion(
  subjectCode,
  containerKey,
  containerId,
  question
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (
    !subject ||
    !subject[containerKey]
  ) {

    return null;
  }


  const container =
    subject[
      containerKey
    ].find(
      function (c) {

        return (
          c.id ===
          containerId
        );

      }
    );


  if (!container) {
    return null;
  }


  if (!container.questions) {
    container.questions = [];
  }


  question.id =
    uid('qq');


  container.questions
    .push(question);


  saveSubjects(
    subjects
  );


  return container;
}


function removeContentQuestion(
  subjectCode,
  containerKey,
  containerId,
  questionId
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {
        return (
          s.code ===
          subjectCode
        );
      }
    );


  if (
    !subject ||
    !subject[containerKey]
  ) {

    return null;
  }


  const container =
    subject[
      containerKey
    ].find(
      function (c) {

        return (
          c.id ===
          containerId
        );

      }
    );


  if (
    !container ||
    !container.questions
  ) {

    return null;
  }


  container.questions =
    container.questions
      .filter(
        function (q) {

          return (
            q.id !==
            questionId
          );

        }
      );


  saveSubjects(
    subjects
  );


  return container;
}


/* =========================================================
   11. QUIZ LOCKOUT
========================================================= */

function isStudentLockedOut(
  quiz,
  studentId
) {

  return !!(
    quiz.lockouts &&
    quiz.lockouts[
      studentId
    ]
  );
}


function lockOutStudent(
  subjectCode,
  quizId,
  studentId,
  reason
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (!subject) {
    return null;
  }


  const quiz =
    (
      subject.quizzes || []
    ).find(
      function (q) {

        return (
          q.id ===
          quizId
        );

      }
    );


  if (!quiz) {
    return null;
  }


  if (!quiz.lockouts) {
    quiz.lockouts = {};
  }


  quiz.lockouts[
    studentId
  ] = {

    reason:
      reason ||
      'left the quiz page',

    lockedAt:
      Date.now()

  };


  saveSubjects(
    subjects
  );


  return quiz;
}


function authorizeStudent(
  subjectCode,
  quizId,
  studentId
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (!subject) {
    return null;
  }


  const quiz =
    (
      subject.quizzes || []
    ).find(
      function (q) {

        return (
          q.id ===
          quizId
        );

      }
    );


  if (
    !quiz ||
    !quiz.lockouts
  ) {

    return null;
  }


  delete quiz.lockouts[
    studentId
  ];


  saveSubjects(
    subjects
  );


  return quiz;
}


/* =========================================================
   12. QUIZ SUBMISSIONS
========================================================= */

function recordQuizSubmission(
  subjectCode,
  quizId,
  studentId,
  answers,
  reason
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (!subject) {
    return null;
  }


  const quiz =
    (
      subject.quizzes || []
    ).find(
      function (q) {

        return (
          q.id ===
          quizId
        );

      }
    );


  if (!quiz) {
    return null;
  }


  if (!quiz.submissions) {
    quiz.submissions = {};
  }


  let autoScore = null;


  const questions =
    quiz.questions || [];


  if (
    questions.length > 0 &&
    questions.every(
      function (q) {

        return (
          q.type === 'mcq' &&
          q.correctIndex !== undefined &&
          q.correctIndex !== null
        );

      }
    )
  ) {

    let correct = 0;


    questions.forEach(
      function (q) {

        const answer =
          answers[q.id];


        if (
          answer !== undefined &&
          Number(answer) ===
          Number(q.correctIndex)
        ) {

          correct++;
        }

      }
    );


    autoScore =
      Math.round(
        (
          correct /
          questions.length
        ) * 100
      );
  }


  quiz.submissions[
    studentId
  ] = {

    answers:
      answers,

    autoScore:
      autoScore,

    reason:
      reason ||
      'submitted',

    submittedAt:
      Date.now()

  };


  saveSubjects(
    subjects
  );


  if (autoScore !== null) {

    recordGrade(
      subjectCode,
      studentId,
      quiz.title,
      autoScore
    );

  }


  return quiz.submissions[
    studentId
  ];
}


/* =========================================================
   13. HOMEWORK
========================================================= */

function addHomework(
  subjectCode,
  data
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (!subject) {
    return null;
  }


  if (!subject.homework) {
    subject.homework = [];
  }


  const homework = {

    id:
      uid('h'),

    title:
      data.title,

    description:
      data.description || '',

    startAt:
      data.startAt,

    dueAt:
      data.dueAt,

    attachment:
      data.attachment || null,

    questions:
      [],

    createdAt:
      Date.now()

  };


  subject.homework
    .push(homework);


  saveSubjects(
    subjects
  );


  return homework;
}


function removeHomework(
  subjectCode,
  homeworkId
) {

  const subjects =
    getSubjects();


  const subject =
    subjects.find(
      function (s) {

        return (
          s.code ===
          subjectCode
        );

      }
    );


  if (
    !subject ||
    !subject.homework
  ) {

    return null;
  }


  subject.homework =
    subject.homework
      .filter(
        function (h) {

          return (
            h.id !==
            homeworkId
          );

        }
      );


  saveSubjects(
    subjects
  );


  return subject;
}


function homeworkStatus(homework) {

  const now =
    Date.now();


  if (
    homework.startAt &&
    now <
    new Date(
      homework.startAt
    ).getTime()
  ) {

    return 'upcoming';
  }


  if (
    homework.dueAt &&
    now >
    new Date(
      homework.dueAt
    ).getTime()
  ) {

    return 'overdue';
  }


  return 'open';
}


/* =========================================================
   14. FILE HELPERS
========================================================= */

const MAX_EMBED_BYTES =
  1.5 *
  1024 *
  1024;


function readFileAsDataUrl(file) {

  return new Promise(
    function (
      resolve,
      reject
    ) {

      if (
        file.size >
        MAX_EMBED_BYTES
      ) {

        reject(
          new Error(
            'TOO_LARGE'
          )
        );

        return;
      }


      const reader =
        new FileReader();


      reader.onload =
        function () {

          resolve(
            reader.result
          );

        };


      reader.onerror =
        function () {

          reject(
            reader.error
          );

        };


      reader.readAsDataURL(
        file
      );

    }
  );
}
function fileTypeLabel(filename) {

  const ext =
    (
      String(
        filename || ''
      )
        .split('.')
        .pop() ||
      ''
    ).toLowerCase();


  if (ext === 'pdf') {
    return 'PDF';
  }


  if (
    ext === 'ppt' ||
    ext === 'pptx'
  ) {

    return 'PPTX';
  }


  if (
    ext === 'doc' ||
    ext === 'docx'
  ) {

    return 'DOC';
  }


  return ext
    ? ext.toUpperCase()
    : 'FILE';
}


/* =========================================================
   15. VALIDATION
========================================================= */

function isValidEmail(email) {

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
    email
  );
}


function setFieldError(
  fieldEl,
  message
) {

  if (!fieldEl) {
    return;
  }


  fieldEl.classList.add(
    'has-error'
  );


  const err =
    fieldEl.querySelector(
      '.field-error'
    );


  if (err) {

    err.textContent =
      message;
  }
}


function clearFieldError(
  fieldEl
) {

  if (fieldEl) {

    fieldEl.classList.remove(
      'has-error'
    );
  }
}


function clearAllFieldErrors(
  formEl
) {

  if (!formEl) {
    return;
  }


  formEl
    .querySelectorAll(
      '.field'
    )
    .forEach(
      clearFieldError
    );
}


function showFormMsg(
  el,
  message,
  type
) {

  if (!el) {
    return;
  }


  el.textContent =
    message;


  el.className =
    'form-msg show ' +
    (
      type ||
      'error'
    );
}


function hideFormMsg(el) {

  if (el) {

    el.className =
      'form-msg';
  }
}


/* =========================================================
   16. THEME
========================================================= */

function initTheme() {

  const saved =
    localStorage.getItem(
      DB.THEME
    ) ||
    'light';


  document
    .documentElement
    .setAttribute(
      'data-theme',
      saved
    );


  updateThemeIcon(
    saved
  );
}


function toggleTheme() {

  const current =
    document
      .documentElement
      .getAttribute(
        'data-theme'
      ) ||
    'light';


  const next =
    current === 'light'
      ? 'dark'
      : 'light';


  document
    .documentElement
    .setAttribute(
      'data-theme',
      next
    );


  localStorage.setItem(
    DB.THEME,
    next
  );


  updateThemeIcon(
    next
  );
}


function updateThemeIcon(theme) {

  document
    .querySelectorAll(
      '[data-theme-icon]'
    )
    .forEach(
      function (el) {

        el.textContent =
          theme === 'dark'
            ? '☀️'
            : '🌙';

      }
    );
}


/* =========================================================
   17. LANGUAGE
========================================================= */

const I18N = {

  en: {

    dashboard:
      'Dashboard',

    mySubjects:
      'My Subjects',

    manageSubjects:
      'Manage Subjects',

    attendance:
      'Attendance',

    logout:
      'Logout',

    login:
      'Login',

    signUp:
      'Sign Up',

    student:
      'Student',

    teacher:
      'Teacher / Staff',

    email:
      'Email Address',

    password:
      'Password',

    confirmPassword:
      'Confirm Password',

    fullName:
      'Full Name',

    signIn:
      'Sign In',

    welcome:
      'Welcome to EduPortal',

    continueGoogle:
      'Continue with Google',

    or:
      'or',

    forgotPassword:
      'Forgot your password? Click here',

    eLearningPlatform:
      'E-Learning Platform',

    academicSystem:
      'Academic System',

    takeAttendance:
      'Take Attendance',

    joinClass:
      'Join a Class',

    accessCode:
      'Access Code',

    announcements:
      'Announcements',

    importantEvents:
      'Important Events',

    notifications:
      'Notifications',

    all:
      'All',

    upcoming:
      'Upcoming',

    exams:
      'Exams',

    overallGrade:
      'Overall Grade',

    attendanceRate:
      'Attendance Rate',

    totalAbsences:
      'Total Absences',

    conductPoints:
      'Conduct Points',

    outstandingFees:
      'Outstanding Fees',

    classLevel:
      'Class Level',

    createNewSubject:
      'Create New Subject',

    subjectName:
      'Subject Name',

    gradeLevel:
      'Grade / Class Level',

    category:
      'Category / Track',

    description:
      'Description',

    yourSubjects:
      'Your Subjects & Codes',

    courseContent:
      'Course Content',

    materials:
      'Materials',

    quizzesExams:
      'Quizzes / Exams',

    homework:
      'Homework',

    classRoster:
      'Class Roster Viewer',

    addGrade:
      'Add Grade',

    remove:
      'Remove',

    present:
      'Present',

    absent:
      'Absent',

    course:
      'Course',

    grades:
      'Grades',

    quizzes:
      'Quizzes',

    open:
      'Open',

    overdue:
      'Overdue',

    start:
      'Start',

    submitQuiz:
      'Submit Quiz',

    manageQuestions:
      'Manage Questions',

    addQuestion:
      'Add Question',

    lockedMode:
      'Locked (exit-monitored, one attempt)',

    freeMode:
      'Free (students can navigate freely)',

    lockedOutStudents:
      'Locked-out students',

    authorize:
      'Authorize Retry',

    quizMode:
      'Quiz Mode',

    timeLimit:
      'Time Limit',

    settings:
      'Settings',

    editProfile:
      'Edit Profile',

    saveChanges:
      'Save Changes',

    changePassword:
      'Change Password',

    currentPassword:
      'Current Password',

    newPassword:
      'New Password',

    confirmNewPassword:
      'Confirm New Password',

    moreSettings:
      'More settings will be added here in a future update.',

    schoolType:
      'School Type',

    calendar:
      'Calendar',

    timetable:
      'Timetable'
  },


  ar: {

    dashboard:
      'الرئيسية',

    mySubjects:
      'موادي',

    manageSubjects:
      'إدارة المواد',

    attendance:
      'الحضور',

    logout:
      'تسجيل الخروج',

    login:
      'تسجيل الدخول',

    signUp:
      'إنشاء حساب',

    student:
      'طالب',

    teacher:
      'معلم / كادر',

    email:
      'البريد الإلكتروني',

    password:
      'كلمة المرور',

    confirmPassword:
      'تأكيد كلمة المرور',

    fullName:
      'الاسم الكامل',

    signIn:
      'تسجيل الدخول',

    welcome:
      'مرحباً بك في EduPortal',

    continueGoogle:
      'المتابعة باستخدام جوجل',

    or:
      'أو',

    forgotPassword:
      'نسيت كلمة المرور؟ اضغط هنا',

    eLearningPlatform:
      'منصة التعلم الإلكتروني',

    academicSystem:
      'النظام الأكاديمي',

    takeAttendance:
      'تسجيل الحضور',

    joinClass:
      'الانضمام إلى مادة',

    accessCode:
      'رمز الدخول',

    announcements:
      'الإعلانات',

    importantEvents:
      'أحداث هامة',

    notifications:
      'الإشعارات',

    all:
      'الكل',

    upcoming:
      'قادمة',

    exams:
      'امتحانات',

    overallGrade:
      'المعدل العام',

    attendanceRate:
      'نسبة الحضور',

    totalAbsences:
      'مجموع الغيابات',

    conductPoints:
      'نقاط السلوك',

    outstandingFees:
      'الرسوم المستحقة',

    classLevel:
      'المستوى الدراسي',

    createNewSubject:
      'إنشاء مادة جديدة',

    subjectName:
      'اسم المادة',

    gradeLevel:
      'المستوى / الصف',

    category:
      'الفئة / التخصص',

    description:
      'الوصف',

    yourSubjects:
      'موادك ورموزها',

    courseContent:
      'محتوى المادة',

    materials:
      'المواد التعليمية',

    quizzesExams:
      'اختبارات / امتحانات',

    homework:
      'الواجبات',

    classRoster:
      'قائمة الطلاب',

    addGrade:
      'إضافة علامة',

    remove:
      'إزالة',

    present:
      'حاضر',

    absent:
      'غائب',

    course:
      'المادة',

    grades:
      'العلامات',

    quizzes:
      'الاختبارات',

    open:
      'مفتوح',

    overdue:
      'متأخر',

    start:
      'ابدأ',

    submitQuiz:
      'تسليم الاختبار',

    manageQuestions:
      'إدارة الأسئلة',

    addQuestion:
      'إضافة سؤال',

    lockedMode:
      'مقفل (مراقبة الخروج، محاولة واحدة)',

    freeMode:
      'حر (يمكن للطالب التنقل بحرية)',

    lockedOutStudents:
      'طلاب محظورون',

    authorize:
      'السماح بإعادة المحاولة',

    quizMode:
      'نمط الاختبار',

    timeLimit:
      'الوقت المحدد',

    settings:
      'الإعدادات',

    editProfile:
      'تعديل الملف الشخصي',

    saveChanges:
      'حفظ التغييرات',

    changePassword:
      'تغيير كلمة المرور',

    currentPassword:
      'كلمة المرور الحالية',

    newPassword:
      'كلمة المرور الجديدة',

    confirmNewPassword:
      'تأكيد كلمة المرور الجديدة',

    moreSettings:
      'سيتم إضافة المزيد من الإعدادات في تحديث مستقبلي.',

    schoolType:
      'نوع المدرسة',

    calendar:
      'التقويم',

    timetable:
      'الجدول'
  }

};


function getLang() {

  return (
    localStorage.getItem(
      DB.LANG
    ) ||
    'en'
  );
}


function applyLang(lang) {

  document
    .documentElement
    .setAttribute(
      'lang',
      lang
    );


  document
    .documentElement
    .setAttribute(
      'dir',
      lang === 'ar'
        ? 'rtl'
        : 'ltr'
    );


  const dict =
    I18N[lang] ||
    I18N.en;


  document
    .querySelectorAll(
      '[data-i18n]'
    )
    .forEach(
      function (el) {

        const key =
          el.getAttribute(
            'data-i18n'
          );


        const value =
          dict[key];


        if (value) {

          el.textContent =
            value;
        }

      }
    );


  document
    .querySelectorAll(
      '[data-i18n-placeholder]'
    )
    .forEach(
      function (el) {

        const key =
          el.getAttribute(
            'data-i18n-placeholder'
          );


        const value =
          dict[key];


        if (value) {

          el.setAttribute(
            'placeholder',
            value
          );
        }

      }
    );


  document
    .querySelectorAll(
      '[data-lang-icon]'
    )
    .forEach(
      function (el) {

        el.textContent =
          lang === 'ar'
            ? 'EN'
            : 'AR';

      }
    );
}


function toggleLang() {

  const next =
    getLang() === 'ar'
      ? 'en'
      : 'ar';


  localStorage.setItem(
    DB.LANG,
    next
  );


  applyLang(
    next
  );
}
/* =========================================================
   18. MOBILE NAV
========================================================= */

function initMobileNav() {

  const btn =
    document.querySelector(
      '[data-hamburger]'
    );


  const links =
    document.querySelector(
      '[data-nav-links]'
    );


  if (
    !btn ||
    !links
  ) {

    return;
  }


  btn.addEventListener(
    'click',
    function () {

      links.classList.toggle(
        'open'
      );

    }
  );
}


/* =========================================================
   19. TOAST
========================================================= */

let toastTimer = null;


function showToast(
  message,
  type
) {

  let toast =
    document.getElementById(
      'globalToast'
    );


  if (!toast) {

    toast =
      document.createElement(
        'div'
      );


    toast.id =
      'globalToast';


    toast.className =
      'toast';


    document.body.appendChild(
      toast
    );
  }


  toast.textContent =
    message;


  toast.className =
    'toast show ' +
    (
      type || ''
    );


  clearTimeout(
    toastTimer
  );


  toastTimer =
    setTimeout(
      function () {

        toast.classList.remove(
          'show'
        );

      },
      3200
    );
}


/* =========================================================
   20. MISC
========================================================= */

function timeAgo(timestamp) {

  const diffMs =
    Date.now() -
    timestamp;


  const mins =
    Math.floor(
      diffMs /
      60000
    );


  if (mins < 1) {
    return 'just now';
  }


  if (mins < 60) {
    return mins + 'm ago';
  }


  const hours =
    Math.floor(
      mins /
      60
    );


  if (hours < 24) {
    return hours + 'h ago';
  }


  const days =
    Math.floor(
      hours /
      24
    );


  return days + 'd ago';
}


function initials(name) {

  if (!name) {
    return '--';
  }


  return String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(
      function (part) {

        return part[0];

      }
    )
    .slice(
      0,
      2
    )
    .join('')
    .toUpperCase();
}


function escapeHtml(str) {

  const div =
    document.createElement(
      'div'
    );


  div.textContent =
    str == null
      ? ''
      : String(str);


  return div.innerHTML;
}


/* =========================================================
   21. SUBJECT BANNER COLORS
========================================================= */

const BANNER_PALETTE = [

  'linear-gradient(135deg,#ec4899,#f472b6)',

  'linear-gradient(135deg,#1f5fc4,#2fb2e8)',

  'linear-gradient(135deg,#7c3aed,#a78bfa)',

  'linear-gradient(135deg,#16a34a,#4ade80)',

  'linear-gradient(135deg,#d97706,#fbbf24)',

  'linear-gradient(135deg,#0f2f66,#1f5fc4)'

];


function bannerColorFor(code) {

  code =
    String(
      code || ''
    );


  let hash = 0;


  for (
    let i = 0;
    i < code.length;
    i++
  ) {

    hash =
      (
        hash * 31 +
        code.charCodeAt(i)
      ) >>> 0;
  }


  return BANNER_PALETTE[
    hash %
    BANNER_PALETTE.length
  ];
}


/* =========================================================
   22. DEMO TILE
========================================================= */

function tileClickHandler(label) {

  return function () {

    showToast(
      '"' +
      label +
      '" isn\'t available in this build yet.',
      'error'
    );

  };
}


function wireDemoTiles() {

  document
    .querySelectorAll(
      '[data-demo-tile]'
    )
    .forEach(
      function (el) {

        el.addEventListener(
          'click',
          function (e) {

            e.preventDefault();


            tileClickHandler(
              el.getAttribute(
                'data-demo-tile'
              )
            )();

          }
        );

      }
    );
}


/* =========================================================
   23. OPTIONAL CALENDAR HELPERS
========================================================= */

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];


function scheduleRowsForSubjects(
  subjects
) {

  const rows = [];


  (
    subjects || []
  ).forEach(
    function (subject) {

      const schedule =
        subject.schedule ||
        subject.timetable ||
        [];


      if (
        Array.isArray(
          schedule
        )
      ) {

        schedule.forEach(
          function (row) {

            rows.push({

              subjectCode:
                subject.code,

              subjectName:
                subject.name,

              section:
                row.section || '',

              day:
                row.day || '',

              start:
                row.start ||
                row.startTime ||
                '',

              end:
                row.end ||
                row.endTime ||
                '',

              room:
                row.room || ''

            });

          }
        );

      }

    }
  );


  return rows;
}


/* ---------------------------------------------------------
   EVENTS FOR STUDENT

   Uses local subject/homework/quiz data for now.
--------------------------------------------------------- */

function addEvent(eventData) {

  const events =
    getEvents();


  const event =
    Object.assign(
      {
        id:
          uid('ev'),

        createdAt:
          Date.now()
      },
      eventData || {}
    );


  events.push(event);

  saveEvents(events);

  return event;
}


function removeEvent(eventId) {

  const events =
    getEvents().filter(
      function (event) {

        return (
          event.id !==
          eventId
        );

      }
    );


  saveEvents(events);
}


function eventsForTeacher(user) {

  if (!user) {
    return [];
  }


  return getEvents().filter(
    function (event) {

      return (
        event.authorId ===
        user.id
      );

    }
  );
}


function eventsForStudent(user) {

  if (!user) {
    return [];
  }


  const subjects =
    getSubjects().filter(
      function (subject) {

        return (
          Array.isArray(
            subject.students
          ) &&
          subject.students.indexOf(
            user.id
          ) !== -1
        );

      }
    );


  const subjectCodes =
    subjects.map(
      function (subject) {

        return subject.code;

      }
    );


  const events =
    getEvents()
      .filter(
        function (event) {

          return (
            !event.subjectCode ||
            subjectCodes.indexOf(
              event.subjectCode
            ) !== -1
          );

        }
      )
      .slice();


  subjects.forEach(
    function (subject) {

      (
        subject.homework || []
      ).forEach(
        function (homework) {

          if (homework.dueAt) {

            events.push({

              id:
                'homework_' +
                homework.id,

              title:
                homework.title ||
                'Homework',

              date:
                homework.dueAt,

              type:
                'homework',

              subjectCode:
                subject.code

            });

          }

        }
      );


      (
        subject.quizzes || []
      ).forEach(
        function (quiz) {

          if (
            quiz.date ||
            quiz.startAt
          ) {

            events.push({

              id:
                'quiz_' +
                quiz.id,

              title:
                quiz.title ||
                'Quiz',

              date:
                quiz.date ||
                quiz.startAt,

              type:
                'exam',

              subjectCode:
                subject.code

            });

          }

        }
      );

    }
  );


  return events;
}


function eventMatchesFilter(
  event,
  filter
) {

  if (
    !filter ||
    filter === 'all'
  ) {

    return true;
  }


  if (
    filter === 'upcoming'
  ) {

    return (
      new Date(
        event.date
      ).getTime() >=
      Date.now()
    );
  }


  if (
    filter === 'exams'
  ) {

    return (
      event.type === 'exam' ||
      event.type === 'quiz'
    );
  }


  return true;
}


/* ---------------------------------------------------------
   CLASSES PER SEMESTER
--------------------------------------------------------- */

const PROMOTION_THRESHOLD = 75;


function nextLevel(level) {

  const levels = [
    'Grade 9',
    'Grade 10',
    'Grade 11',
    'Grade 12',
    'Freshman',
    'Sophomore'
  ];


  const index =
    levels.indexOf(level);


  if (
    index === -1 ||
    index >=
    levels.length - 1
  ) {

    return null;
  }


  return levels[
    index + 1
  ];
}


function isEligibleForPromotion(
  studentId
) {

  const student =
    getUsers().find(
      function (user) {

        return (
          user.id ===
          studentId
        );

      }
    );


  if (
    !student ||
    !nextLevel(
      student.level
    )
  ) {

    return false;
  }


  const average =
    computeStudentOverallGrade(
      studentId
    );


  return (
    average !== null &&
    average >=
    PROMOTION_THRESHOLD
  );
}


function promoteStudent(
  studentId
) {

  const student =
    getUsers().find(
      function (user) {

        return (
          user.id ===
          studentId
        );

      }
    );


  if (
    !student ||
    !isEligibleForPromotion(
      studentId
    )
  ) {

    return null;
  }


  const level =
    nextLevel(
      student.level
    );


  if (!level) {
    return null;
  }


  return updateUser(
    studentId,
    {
      level:
        level
    }
  );
}


function classesPerSemester(
  subjects
) {

  let weekly = 0;


  (
    subjects || []
  ).forEach(
    function (subject) {

      const schedule =
        subject.schedule ||
        subject.timetable ||
        [];


      if (
        Array.isArray(
          schedule
        )
      ) {

        weekly +=
          schedule.length;
      }

    }
  );


  /*
    Approximate 16-week semester.
  */

  return weekly *
    16;
}
/* =========================================================
   24. GLOBAL INIT
========================================================= */

document.addEventListener(
  'DOMContentLoaded',
  async function () {

    /* -------------------------------------
       Global UI
    ------------------------------------- */

    initTheme();

    applyLang(
      getLang()
    );

    initMobileNav();

    wireDemoTiles();


    /* -------------------------------------
       Theme button
    ------------------------------------- */

    const themeBtn =
      document.querySelector(
        '[data-theme-toggle]'
      );


    if (themeBtn) {

      themeBtn.addEventListener(
        'click',
        toggleTheme
      );
    }


    /* -------------------------------------
       Language button
    ------------------------------------- */

    const langBtn =
      document.querySelector(
        '[data-lang-toggle]'
      );


    if (langBtn) {

      langBtn.addEventListener(
        'click',
        toggleLang
      );
    }


    /* -------------------------------------
       Logout buttons
       Supports more than one if necessary.
    ------------------------------------- */

    document
      .querySelectorAll(
        '[data-logout]'
      )
      .forEach(
        function (logoutBtn) {

          logoutBtn.addEventListener(
            'click',
            function (e) {

              e.preventDefault();

              logout();

            }
          );

        }
      );


    /* -------------------------------------
       Page initialization
    ------------------------------------- */

    const page =
      document.body.getAttribute(
        'data-page'
      );


    /*
      Refresh subjects from backend before
      loading logged-in pages.
    */

    if (
      page !== 'index' &&
      getToken() &&
      getCurrentUser()
    ) {

      try {

        await refreshSubjectsFromBackend();

      } catch (error) {

        console.warn(
          'Could not refresh subjects from backend:',
          error
        );

      }
    }


    if (
      page === 'index' &&
      typeof initIndexPage === 'function'
    ) {
      initIndexPage();
    }


    if (
      page === 'student-dashboard' &&
      typeof initStudentDashboard === 'function'
    ) {
      initStudentDashboard();
    }


    if (
      page === 'student-elearning' &&
      typeof initStudentElearning === 'function'
    ) {
      initStudentElearning();
    }


    if (
      page === 'student-course' &&
      typeof initStudentCourse === 'function'
    ) {
      initStudentCourse();
    }


    if (
      page === 'student-calendar' &&
      typeof initStudentCalendar === 'function'
    ) {
      initStudentCalendar();
    }


    if (
      page === 'student-academic' &&
      typeof initStudentAcademic === 'function'
    ) {
      initStudentAcademic();
    }


    if (
      page === 'student-settings' &&
      typeof initStudentSettings === 'function'
    ) {
      initStudentSettings();
    }


    if (
      page === 'teacher-dashboard' &&
      typeof initTeacherDashboard === 'function'
    ) {
      initTeacherDashboard();
    }


    if (
      page === 'teacher-manage' &&
      typeof initTeacherManage === 'function'
    ) {
      initTeacherManage();
    }


    if (
      page === 'teacher-course' &&
      typeof initTeacherCourse === 'function'
    ) {
      initTeacherCourse();
    }


    if (
      page === 'teacher-timetable' &&
      typeof initTeacherTimetable === 'function'
    ) {
      initTeacherTimetable();
    }


    if (
      page === 'teacher-settings' &&
      typeof initTeacherSettings === 'function'
    ) {
      initTeacherSettings();
    }


    /* -------------------------------------
       Google Sign-In placeholder
    ------------------------------------- */

    document
      .querySelectorAll(
        '[data-google-signin]'
      )
      .forEach(
        function (btn) {

          btn.addEventListener(
            'click',
            function () {

              showToast(
                'Google Sign-In is not configured yet.',
                'error'
              );

            }
          );

        }
      );

  }
);