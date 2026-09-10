'use strict';

const express = require('express');
const db = require('../db');
const {
  uid,
  requireAuth,
  requireRole
} = require('../util');

const router = express.Router();

const LEVEL_ORDER = [
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
  'Freshman',
  'Sophomore'
];

const PROMOTION_THRESHOLD = 60;


/* =========================================================
   HELPERS
========================================================= */

function dateKey(ts) {
  return new Date(ts).toDateString();
}


function getSubjectByCode(code) {
  return db
    .prepare(`
      SELECT *
      FROM subjects
      WHERE code = ?
    `)
    .get(code);
}


function getEnrollment(subjectId, studentId) {
  return db
    .prepare(`
      SELECT *
      FROM enrollments
      WHERE subject_id = ?
      AND student_id = ?
    `)
    .get(
      subjectId,
      studentId
    );
}


function assertOwnsSubject(req, res, code) {

  const subject =
    getSubjectByCode(code);


  if (!subject) {

    res
      .status(404)
      .json({
        error:
          'Subject not found'
      });

    return null;

  }


  if (
    String(subject.teacher_id) !==
    String(req.user.id)
  ) {

    res
      .status(403)
      .json({
        error:
          'Not your subject'
      });

    return null;

  }


  return subject;
}


function assertCanReadSubjectRecords(
  req,
  res,
  code
) {

  const subject =
    getSubjectByCode(code);


  if (!subject) {

    res
      .status(404)
      .json({
        error:
          'Subject not found'
      });

    return null;

  }


  if (
    req.user.role ===
    'teacher'
  ) {

    if (
      String(subject.teacher_id) !==
      String(req.user.id)
    ) {

      res
        .status(403)
        .json({
          error:
            'Not your subject'
        });

      return null;

    }


    return subject;

  }


  if (
    req.user.role ===
    'student'
  ) {

    const enrollment =
      getEnrollment(
        subject.id,
        req.user.id
      );


    if (!enrollment) {

      res
        .status(403)
        .json({
          error:
            'You are not enrolled in this subject'
        });

      return null;

    }


    return subject;

  }


  res
    .status(403)
    .json({
      error:
        'Forbidden'
    });


  return null;
}


/* =========================================================
   ATTENDANCE — TEACHER WRITE
========================================================= */

router.post(
  '/subjects/:code/attendance',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      assertOwnsSubject(
        req,
        res,
        req.params.code
      );


    if (!subject) {
      return;
    }


    const body =
      req.body ||
      {};


    const studentId =
      body.studentId;


    const status =
      body.status;


    if (
      !studentId ||
      ![
        'present',
        'absent'
      ].includes(status)
    ) {

      return res
        .status(400)
        .json({
          error:
            'studentId and valid status are required'
        });

    }


    const enrollment =
      getEnrollment(
        subject.id,
        studentId
      );


    if (!enrollment) {

      return res
        .status(400)
        .json({
          error:
            'Student is not enrolled in this subject'
        });

    }


    const today =
      dateKey(
        Date.now()
      );


    const rows =
      db
        .prepare(`
          SELECT *
          FROM attendance
          WHERE subject_id = ?
          AND student_id = ?
        `)
        .all(
          subject.id,
          studentId
        );


    const existing =
      rows.find(
        function (row) {

          return (
            dateKey(row.date) ===
            today
          );

        }
      );


    if (existing) {

      db.prepare(`
        UPDATE attendance
        SET
          status = ?,
          date = ?
        WHERE id = ?
      `)
      .run(
        status,
        Date.now(),
        existing.id
      );


    } else {

      db.prepare(`
        INSERT INTO attendance (
          id,
          subject_id,
          student_id,
          status,
          date
        )
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(
        uid('att'),
        subject.id,
        studentId,
        status,
        Date.now()
      );

    }


    res.json({
      ok:
        true
    });

  }
);


/* =========================================================
   ATTENDANCE — READ
========================================================= */

router.get(
  '/subjects/:code/attendance',
  requireAuth,
  function (req, res) {

    const subject =
      assertCanReadSubjectRecords(
        req,
        res,
        req.params.code
      );


    if (!subject) {
      return;
    }


    let rows;


    if (
      req.user.role ===
      'student'
    ) {

      rows =
        db
          .prepare(`
            SELECT
              a.id,
              a.student_id,
              a.status,
              a.date
            FROM attendance a
            WHERE a.subject_id = ?
            AND a.student_id = ?
            ORDER BY a.date DESC
          `)
          .all(
            subject.id,
            req.user.id
          );


    } else {

      rows =
        db
          .prepare(`
            SELECT
              a.id,
              a.student_id,
              a.status,
              a.date
            FROM attendance a
            WHERE a.subject_id = ?
            ORDER BY a.date DESC
          `)
          .all(
            subject.id
          );

    }


    res.json(

      rows.map(
        function (row) {

          return {

            id:
              row.id,

            studentId:
              row.student_id,

            status:
              row.status,

            date:
              row.date

          };

        }
      )

    );

  }
);


/* =========================================================
   GRADES — TEACHER WRITE
========================================================= */

router.post(
  '/subjects/:code/grades',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const subject =
      assertOwnsSubject(
        req,
        res,
        req.params.code
      );


    if (!subject) {
      return;
    }


    const body =
      req.body ||
      {};


    const studentId =
      body.studentId;


    const label =
      String(
        body.label ||
        ''
      ).trim();


    const score =
      body.score;


    if (
      !studentId ||
      !label ||
      typeof score !==
      'number'
    ) {

      return res
        .status(400)
        .json({
          error:
            'studentId, label and numeric score are required'
        });

    }


    if (
      score < 0 ||
      score > 100
    ) {

      return res
        .status(400)
        .json({
          error:
            'Score must be between 0 and 100'
        });

    }


    const enrollment =
      getEnrollment(
        subject.id,
        studentId
      );


    if (!enrollment) {

      return res
        .status(400)
        .json({
          error:
            'Student is not enrolled in this subject'
        });

    }


    const id =
      uid('g');


    const date =
      Date.now();


    db.prepare(`
      INSERT INTO grades (
        id,
        subject_id,
        student_id,
        label,
        score,
        date
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      id,
      subject.id,
      studentId,
      label,
      score,
      date
    );


    res
      .status(201)
      .json({

        ok:
          true,

        grade: {

          id:
            id,

          studentId:
            studentId,

          label:
            label,

          score:
            score,

          date:
            date

        }

      });

  }
);


/* =========================================================
   GRADES — READ
========================================================= */

router.get(
  '/subjects/:code/grades',
  requireAuth,
  function (req, res) {

    const subject =
      assertCanReadSubjectRecords(
        req,
        res,
        req.params.code
      );


    if (!subject) {
      return;
    }


    let rows;


    if (
      req.user.role ===
      'student'
    ) {

      rows =
        db
          .prepare(`
            SELECT
              g.id,
              g.student_id,
              g.label,
              g.score,
              g.date
            FROM grades g
            WHERE g.subject_id = ?
            AND g.student_id = ?
            ORDER BY g.date DESC
          `)
          .all(
            subject.id,
            req.user.id
          );


    } else {

      rows =
        db
          .prepare(`
            SELECT
              g.id,
              g.student_id,
              g.label,
              g.score,
              g.date
            FROM grades g
            WHERE g.subject_id = ?
            ORDER BY g.date DESC
          `)
          .all(
            subject.id
          );

    }


    res.json(

      rows.map(
        function (row) {

          return {

            id:
              row.id,

            studentId:
              row.student_id,

            label:
              row.label,

            score:
              row.score,

            date:
              row.date

          };

        }
      )

    );

  }
);


/* =========================================================
   STUDENT SUMMARY
========================================================= */

router.get(
  '/students/:id/summary',
  requireAuth,
  function (req, res) {

    const studentId =
      req.params.id;


    if (
      req.user.role ===
      'student' &&
      String(req.user.id) !==
      String(studentId)
    ) {

      return res
        .status(403)
        .json({
          error:
            'Forbidden'
        });

    }


    const grades =
      db
        .prepare(`
          SELECT score
          FROM grades
          WHERE student_id = ?
        `)
        .all(
          studentId
        );


    const overallGrade =

      grades.length

        ? Math.round(

            grades.reduce(
              function (sum, row) {

                return (
                  sum +
                  row.score
                );

              },
              0
            )

            /

            grades.length

          )

        : null;


    const attendance =
      db
        .prepare(`
          SELECT status
          FROM attendance
          WHERE student_id = ?
        `)
        .all(
          studentId
        );


    const present =
      attendance
        .filter(
          function (row) {

            return (
              row.status ===
              'present'
            );

          }
        )
        .length;


    const absent =
      attendance
        .filter(
          function (row) {

            return (
              row.status ===
              'absent'
            );

          }
        )
        .length;


    const total =
      present +
      absent;


    const rate =

      total > 0

        ? Math.round(
            (
              present /
              total
            ) *
            100
          )

        : null;


    res.json({

      overallGrade:
        overallGrade,

      attendance: {

        present:
          present,

        absent:
          absent,

        rate:
          rate

      }

    });

  }
);


/* =========================================================
   STUDENT HISTORY
========================================================= */

router.get(
  '/students/:id/history',
  requireAuth,
  function (req, res) {

    const studentId =
      req.params.id;


    if (
      req.user.role ===
      'student' &&
      String(req.user.id) !==
      String(studentId)
    ) {

      return res
        .status(403)
        .json({
          error:
            'Forbidden'
        });

    }


    const grades =
      db
        .prepare(`
          SELECT
            g.date,
            s.name AS subject,
            'grade' AS type,
            g.label AS detail,
            g.score
          FROM grades g
          JOIN subjects s
            ON s.id = g.subject_id
          WHERE g.student_id = ?
        `)
        .all(
          studentId
        );


    const attendance =
      db
        .prepare(`
          SELECT
            a.date,
            s.name AS subject,
            'attendance' AS type,
            a.status AS detail
          FROM attendance a
          JOIN subjects s
            ON s.id = a.subject_id
          WHERE a.student_id = ?
        `)
        .all(
          studentId
        );


    const history =
      grades
        .concat(
          attendance
        )
        .sort(
          function (a, b) {

            return (
              b.date -
              a.date
            );

          }
        );


    res.json(
      history
    );

  }
);


/* =========================================================
   PROMOTE STUDENT
========================================================= */

router.post(
  '/students/:id/promote',
  requireAuth,
  requireRole('teacher'),
  function (req, res) {

    const student =
      db
        .prepare(`
          SELECT *
          FROM users
          WHERE id = ?
          AND role = ?
        `)
        .get(
          req.params.id,
          'student'
        );


    if (!student) {

      return res
        .status(404)
        .json({
          error:
            'Student not found'
        });

    }


    const grades =
      db
        .prepare(`
          SELECT score
          FROM grades
          WHERE student_id = ?
        `)
        .all(
          student.id
        );


    const overallGrade =

      grades.length

        ? Math.round(

            grades.reduce(
              function (sum, row) {

                return (
                  sum +
                  row.score
                );

              },
              0
            )

            /

            grades.length

          )

        : null;


    if (
      overallGrade ===
      null ||
      overallGrade <
      PROMOTION_THRESHOLD
    ) {

      return res
        .status(400)
        .json({
          error:
            'Student is not yet eligible for promotion'
        });

    }


    const index =
      LEVEL_ORDER.indexOf(
        student.level
      );


    if (
      index === -1 ||
      index ===
      LEVEL_ORDER.length - 1
    ) {

      return res
        .status(400)
        .json({
          error:
            'No further level to promote to'
        });

    }


    const nextLevel =
      LEVEL_ORDER[
        index + 1
      ];


    db.prepare(`
      UPDATE users
      SET level = ?
      WHERE id = ?
    `)
    .run(
      nextLevel,
      student.id
    );


    res.json({

      ok:
        true,

      level:
        nextLevel

    });

  }
);


/* =========================================================
   EXPORT
========================================================= */

module.exports =
  router;