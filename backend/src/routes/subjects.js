'use strict';

const express = require('express');
const db = require('../db');
const {
  uid,
  requireAuth,
  requireRole
} = require('../util');

const router = express.Router();


/* =========================================================
   DATABASE MIGRATION
========================================================= */

function hasSubjectColumn(name) {
  const columns = db
    .prepare('PRAGMA table_info(subjects)')
    .all();

  return columns.some(function (column) {
    return column.name === name;
  });
}


function ensureSubjectColumn(name, definition) {
  if (hasSubjectColumn(name)) {
    return;
  }

  db.prepare(
    'ALTER TABLE subjects ADD COLUMN ' +
    name +
    ' ' +
    definition
  ).run();

  console.log(
    'Added subjects column:',
    name
  );
}


ensureSubjectColumn(
  'level',
  'TEXT'
);

ensureSubjectColumn(
  'track',
  'TEXT'
);

ensureSubjectColumn(
  'description',
  "TEXT NOT NULL DEFAULT ''"
);

ensureSubjectColumn(
  'section',
  'TEXT'
);

ensureSubjectColumn(
  'syllabus',
  "TEXT NOT NULL DEFAULT '[]'"
);

ensureSubjectColumn(
  'textbook',
  "TEXT NOT NULL DEFAULT '[]'"
);

ensureSubjectColumn(
  'slides',
  "TEXT NOT NULL DEFAULT '[]'"
);


/* =========================================================
   JSON HELPERS
========================================================= */

function safeJsonParse(value, fallback) {
  if (
    value === undefined ||
    value === null ||
    value === ''
  ) {
    return fallback;
  }

  if (
    Array.isArray(value) ||
    (
      typeof value === 'object' &&
      value !== null
    )
  ) {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch (error) {
    return fallback;
  }
}


function jsonArray(value) {
  return JSON.stringify(
    Array.isArray(value)
      ? value
      : []
  );
}


/* =========================================================
   SUBJECT CODE
========================================================= */

function cleanCodePart(value) {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}


function generateSubjectCode(name) {
  let prefix =
    cleanCodePart(name);

  if (!prefix) {
    prefix = 'SUBJ';
  }

  let code;

  do {
    const random =
      Math.floor(
        100 +
        Math.random() * 900
      );

    code =
      prefix +
      '-' +
      random;

  } while (
    db
      .prepare(
        'SELECT id FROM subjects WHERE code = ?'
      )
      .get(code)
  );

  return code;
}


/* =========================================================
   SUBJECT HELPERS
========================================================= */

function getSubjectRowByCode(code) {
  return db.prepare(`
    SELECT
      s.*,
      u.name AS teacher_name
    FROM subjects s
    JOIN users u
      ON u.id = s.teacher_id
    WHERE UPPER(s.code) = UPPER(?)
  `).get(code);
}


function requireOwnedSubject(req, res) {
  const subject =
    getSubjectRowByCode(
      req.params.code
    );

  if (!subject) {
    res.status(404).json({
      error: 'Subject not found'
    });

    return null;
  }

  if (
    String(subject.teacher_id) !==
    String(req.user.id)
  ) {
    res.status(403).json({
      error: 'You do not own this subject'
    });

    return null;
  }

  return subject;
}


/* =========================================================
   SERIALIZER
========================================================= */

function serializeSubject(
  row,
  options
) {
  options =
    options || {};

  const includeStudents =
    options.includeStudents === true;

  const studentId =
    options.studentId || null;

  const enrollments =
    db.prepare(`
      SELECT
        e.student_id,
        e.section,
        e.joined_at,
        u.name,
        u.email,
        u.level
      FROM enrollments e
      JOIN users u
        ON u.id = e.student_id
      WHERE e.subject_id = ?
      ORDER BY u.name COLLATE NOCASE ASC
    `).all(row.id);

  let myEnrollment =
    null;

  if (studentId) {
    myEnrollment =
      enrollments.find(
        function (item) {
          return (
            String(item.student_id) ===
            String(studentId)
          );
        }
      ) || null;
  }

  const result = {
    id:
      row.id,

    code:
      row.code,

    name:
      row.name,

    teacherId:
      row.teacher_id,

    teacherName:
      row.teacher_name || '',

    level:
      row.level || '',

    track:
      row.track || '',

    description:
      row.description || '',

    section:
      row.section || null,

    mySection:
      myEnrollment
        ? myEnrollment.section || null
        : null,

    sections:
      safeJsonParse(
        row.sections,
        []
      ),

    schedule:
      safeJsonParse(
        row.schedule,
        []
      ),

    materials:
      safeJsonParse(
        row.materials,
        []
      ),

    syllabus:
      safeJsonParse(
        row.syllabus,
        []
      ),

    textbook:
      safeJsonParse(
        row.textbook,
        []
      ),

    slides:
      safeJsonParse(
        row.slides,
        []
      ),

    quizzes:
      safeJsonParse(
        row.quizzes,
        []
      ),

    homework:
      safeJsonParse(
        row.homework,
        []
      ),

    studentCount:
      enrollments.length,

    createdAt:
      row.created_at
  };

  if (includeStudents) {
    result.students =
      enrollments.map(
        function (student) {
          return student.student_id;
        }
      );
  } else {
    result.students = [];
  }

  return result;
}


/* =========================================================
   CREATE SUBJECT
========================================================= */

router.post(
  '/',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const body =
      req.body || {};

    const name =
      String(
        body.name || ''
      ).trim();

    if (!name) {
      return res
        .status(400)
        .json({
          error:
            'Subject name is required'
        });
    }

    const id =
      uid('sub');

    const code =
      generateSubjectCode(name);

    const createdAt =
      Date.now();

    try {
      db.prepare(`
        INSERT INTO subjects (
          id,
          code,
          name,
          teacher_id,
          level,
          track,
          description,
          section,
          sections,
          schedule,
          materials,
          syllabus,
          textbook,
          slides,
          quizzes,
          homework,
          created_at
        )
        VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?, ?, ?, ?, ?
        )
      `).run(
        id,
        code,
        name,
        req.user.id,

        body.level || null,
        body.track || null,
        body.description || '',
        body.section || null,

        jsonArray(
          body.sections
        ),

        jsonArray(
          body.schedule
        ),

        jsonArray(
          body.materials
        ),

        jsonArray(
          body.syllabus
        ),

        jsonArray(
          body.textbook
        ),

        jsonArray(
          body.slides
        ),

        jsonArray(
          body.quizzes
        ),

        jsonArray(
          body.homework
        ),

        createdAt
      );

      const row =
        getSubjectRowByCode(
          code
        );

      res
        .status(201)
        .json(
          serializeSubject(
            row,
            {
              includeStudents: true
            }
          )
        );

    } catch (error) {
      console.error(
        'Create subject error:',
        error
      );

      res
        .status(500)
        .json({
          error:
            'Could not create subject'
        });
    }
  }
);


/* =========================================================
   TEACHER — MY SUBJECTS
========================================================= */

router.get(
  '/mine',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const rows =
      db.prepare(`
        SELECT
          s.*,
          u.name AS teacher_name
        FROM subjects s
        JOIN users u
          ON u.id = s.teacher_id
        WHERE s.teacher_id = ?
        ORDER BY s.created_at DESC
      `).all(
        req.user.id
      );

    res.json(
      rows.map(
        function (row) {
          return serializeSubject(
            row,
            {
              includeStudents: true
            }
          );
        }
      )
    );
  }
);


/* =========================================================
   STUDENT — ENROLLED SUBJECTS
========================================================= */

router.get(
  '/enrolled',
  requireAuth,
  requireRole('student'),
  function (req, res) {

    const rows =
      db.prepare(`
        SELECT
          s.*,
          u.name AS teacher_name,
          e.section AS enrollment_section
        FROM enrollments e
        JOIN subjects s
          ON s.id = e.subject_id
        JOIN users u
          ON u.id = s.teacher_id
        WHERE e.student_id = ?
        ORDER BY e.joined_at DESC
      `).all(
        req.user.id
      );

    res.json(
      rows.map(
        function (row) {

          const subject =
            serializeSubject(
              row,
              {
                studentId:
                  req.user.id
              }
            );

          subject.mySection =
            row.enrollment_section ||
            subject.mySection ||
            null;

          subject.section =
            subject.section ||
            row.enrollment_section ||
            null;

          return subject;
        }
      )
    );
  }
);


/* =========================================================
   GET ONE SUBJECT
========================================================= */

router.get(
  '/:code',
  requireAuth,
  function (req, res) {

    const row =
      getSubjectRowByCode(
        req.params.code
      );

    if (!row) {
      return res
        .status(404)
        .json({
          error:
            'Subject not found'
        });
    }

    const isTeacherOwner =
      req.user.role ===
        'teacher' &&
      String(row.teacher_id) ===
        String(req.user.id);

    let studentEnrollment =
      null;

    if (
      req.user.role ===
      'student'
    ) {
      studentEnrollment =
        db.prepare(`
          SELECT section
          FROM enrollments
          WHERE subject_id = ?
          AND student_id = ?
        `).get(
          row.id,
          req.user.id
        );
    }

    /*
      Students may only open courses
      they are actually enrolled in.
    */

    if (
      req.user.role ===
        'student' &&
      !studentEnrollment
    ) {
      return res
        .status(403)
        .json({
          error:
            'You are not enrolled in this subject'
        });
    }

    if (
      req.user.role ===
        'teacher' &&
      !isTeacherOwner
    ) {
      return res
        .status(403)
        .json({
          error:
            'You do not own this subject'
        });
    }

    const serialized =
      serializeSubject(
        row,
        {
          includeStudents:
            isTeacherOwner,

          studentId:
            studentEnrollment
              ? req.user.id
              : null
        }
      );

    if (studentEnrollment) {
      serialized.mySection =
        studentEnrollment.section ||
        null;

      serialized.section =
        serialized.section ||
        studentEnrollment.section ||
        null;
    }

    res.json(
      serialized
    );
  }
);


/* =========================================================
   STUDENT — JOIN SUBJECT
========================================================= */

router.post(
  '/:code/join',
  requireAuth,
  requireRole('student'),
  function (req, res) {

    const subject =
      getSubjectRowByCode(
        req.params.code
      );

    if (!subject) {
      return res
        .status(404)
        .json({
          error:
            'Subject not found'
        });
    }

    const existing =
      db.prepare(`
        SELECT *
        FROM enrollments
        WHERE subject_id = ?
        AND student_id = ?
      `).get(
        subject.id,
        req.user.id
      );

    if (existing) {
      return res.json({
        ok: true,
        alreadyEnrolled: true,
        code: subject.code
      });
    }

    const requestedSection =
      req.body &&
      req.body.section
        ? String(
            req.body.section
          ).trim()
        : null;

    const availableSections =
      safeJsonParse(
        subject.sections,
        []
      );

    let section =
      requestedSection;

    if (
      !section &&
      subject.section
    ) {
      section =
        subject.section;
    }

    if (
      !section &&
      availableSections.length === 1
    ) {
      section =
        availableSections[0];
    }

    try {
      db.prepare(`
        INSERT INTO enrollments (
          id,
          subject_id,
          student_id,
          section,
          joined_at
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        uid('enr'),
        subject.id,
        req.user.id,
        section,
        Date.now()
      );

      res.status(201).json({
        ok: true,
        code: subject.code,
        section: section || null
      });

    } catch (error) {
      console.error(
        'Join subject error:',
        error
      );

      res.status(500).json({
        error:
          'Could not join subject'
      });
    }
  }
);


/* =========================================================
   STUDENT — LEAVE SUBJECT
========================================================= */

router.delete(
  '/:code/leave',
  requireAuth,
  requireRole('student'),
  function (req, res) {

    const subject =
      getSubjectRowByCode(
        req.params.code
      );

    if (!subject) {
      return res
        .status(404)
        .json({
          error:
            'Subject not found'
        });
    }

    try {
      db.prepare(`
        DELETE FROM enrollments
        WHERE subject_id = ?
        AND student_id = ?
      `).run(
        subject.id,
        req.user.id
      );

      res.json({
        ok: true
      });

    } catch (error) {
      console.error(
        'Leave subject error:',
        error
      );

      res.status(500).json({
        error:
          'Could not leave subject'
      });
    }
  }
);


/* =========================================================
   TEACHER — ROSTER
========================================================= */

router.get(
  '/:code/roster',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      requireOwnedSubject(
        req,
        res
      );

    if (!subject) {
      return;
    }

    const roster =
      db.prepare(`
        SELECT
          u.id,
          u.name,
          u.email,
          u.level,
          e.section,
          e.joined_at
        FROM enrollments e
        JOIN users u
          ON u.id = e.student_id
        WHERE e.subject_id = ?
        ORDER BY u.name COLLATE NOCASE ASC
      `).all(
        subject.id
      );

    res.json(
      roster.map(
        function (student) {
          return {
            id:
              student.id,

            name:
              student.name,

            email:
              student.email,

            level:
              student.level,

            section:
              student.section,

            joinedAt:
              student.joined_at
          };
        }
      )
    );
  }
);


/* =========================================================
   UPDATE GENERAL SUBJECT INFO
========================================================= */

router.patch(
  '/:code',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      requireOwnedSubject(
        req,
        res
      );

    if (!subject) {
      return;
    }

    const body =
      req.body || {};

    const name =
      body.name !== undefined
        ? String(body.name).trim()
        : subject.name;

    const level =
      body.level !== undefined
        ? body.level
        : subject.level;

    const track =
      body.track !== undefined
        ? body.track
        : subject.track;

    const description =
      body.description !== undefined
        ? body.description
        : subject.description;

    const section =
      body.section !== undefined
        ? body.section
        : subject.section;

    const sections =
      body.sections !== undefined
        ? jsonArray(body.sections)
        : subject.sections;

    const schedule =
      body.schedule !== undefined
        ? jsonArray(body.schedule)
        : subject.schedule;

    try {
      db.prepare(`
        UPDATE subjects
        SET
          name = ?,
          level = ?,
          track = ?,
          description = ?,
          section = ?,
          sections = ?,
          schedule = ?
        WHERE id = ?
      `).run(
        name,
        level,
        track,
        description,
        section,
        sections,
        schedule,
        subject.id
      );

      const updated =
        getSubjectRowByCode(
          subject.code
        );

      res.json(
        serializeSubject(
          updated,
          {
            includeStudents: true
          }
        )
      );

    } catch (error) {
      console.error(
        'Update subject error:',
        error
      );

      res.status(500).json({
        error:
          'Could not update subject'
      });
    }
  }
);


/* =========================================================
   UPDATE COURSE CONTENT
   THIS IS THE IMPORTANT FIX
========================================================= */

router.patch(
  '/:code/content',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      requireOwnedSubject(
        req,
        res
      );

    if (!subject) {
      return;
    }

    const body =
      req.body || {};

    /*
      Only replace a field when it is actually
      included in the PATCH request.

      Otherwise keep the existing database value.
    */

    const materials =
      body.materials !== undefined
        ? jsonArray(body.materials)
        : subject.materials;

    const syllabus =
      body.syllabus !== undefined
        ? jsonArray(body.syllabus)
        : subject.syllabus;

    const textbook =
      body.textbook !== undefined
        ? jsonArray(body.textbook)
        : subject.textbook;

    const slides =
      body.slides !== undefined
        ? jsonArray(body.slides)
        : subject.slides;

    const quizzes =
      body.quizzes !== undefined
        ? jsonArray(body.quizzes)
        : subject.quizzes;

    const homework =
      body.homework !== undefined
        ? jsonArray(body.homework)
        : subject.homework;


    try {
      db.prepare(`
        UPDATE subjects
        SET
          materials = ?,
          syllabus = ?,
          textbook = ?,
          slides = ?,
          quizzes = ?,
          homework = ?
        WHERE id = ?
      `).run(
        materials,
        syllabus,
        textbook,
        slides,
        quizzes,
        homework,
        subject.id
      );


      /*
        Read it back immediately from SQLite.
        This lets us verify we really persisted it.
      */

      const updated =
        getSubjectRowByCode(
          subject.code
        );


      console.log(
        'Course content saved:',
        {
          code:
            updated.code,

          syllabus:
            safeJsonParse(
              updated.syllabus,
              []
            ).length,

          textbook:
            safeJsonParse(
              updated.textbook,
              []
            ).length,

          slides:
            safeJsonParse(
              updated.slides,
              []
            ).length,

          quizzes:
            safeJsonParse(
              updated.quizzes,
              []
            ).length,

          homework:
            safeJsonParse(
              updated.homework,
              []
            ).length
        }
      );


      res.json(
        serializeSubject(
          updated,
          {
            includeStudents: true
          }
        )
      );


    } catch (error) {

      console.error(
        'Update course content error:',
        error
      );


      res
        .status(500)
        .json({
          error:
            'Could not save course content'
        });

    }
  }
);


/* =========================================================
   DELETE SUBJECT
========================================================= */

router.delete(
  '/:code',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      requireOwnedSubject(
        req,
        res
      );

    if (!subject) {
      return;
    }

    try {
      const transaction =
        db.transaction(
          function () {

            db.prepare(`
              DELETE FROM attendance
              WHERE subject_id = ?
            `).run(
              subject.id
            );

            db.prepare(`
              DELETE FROM grades
              WHERE subject_id = ?
            `).run(
              subject.id
            );

            db.prepare(`
              DELETE FROM enrollments
              WHERE subject_id = ?
            `).run(
              subject.id
            );

            db.prepare(`
              DELETE FROM events
              WHERE subject_id = ?
            `).run(
              subject.id
            );

            db.prepare(`
              DELETE FROM subjects
              WHERE id = ?
            `).run(
              subject.id
            );
          }
        );

      transaction();

      res.json({
        ok: true,
        code: subject.code
      });

    } catch (error) {
      console.error(
        'Delete subject error:',
        error
      );

      res.status(500).json({
        error:
          'Could not delete subject'
      });
    }
  }
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;