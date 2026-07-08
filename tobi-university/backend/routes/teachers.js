const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const { computeLetterGrade } = require('../utils/grade');

const router = express.Router();

function getTeacherByUserId(userId) {
  return db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(userId);
}

function assertOwnsCourse(teacherId, courseId, res) {
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(courseId);
  if (!course) {
    res.status(404).json({ error: 'Course not found.' });
    return null;
  }
  if (course.teacher_id !== teacherId) {
    res.status(403).json({ error: 'You are not assigned to this course.' });
    return null;
  }
  return course;
}

// GET /api/teachers/me - profile
router.get('/me', authenticate, authorize('teacher'), (req, res) => {
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, t.staff_id, t.department
    FROM teachers t JOIN users u ON t.user_id = u.id
    WHERE u.id = ?
  `).get(req.user.id);
  if (!row) return res.status(404).json({ error: 'Teacher profile not found.' });
  res.json({ profile: row });
});

// GET /api/teachers/me/courses - courses assigned to this teacher
router.get('/me/courses', authenticate, authorize('teacher'), (req, res) => {
  const teacher = getTeacherByUserId(req.user.id);
  if (!teacher) return res.status(404).json({ error: 'Teacher profile not found.' });

  const rows = db.prepare(`
    SELECT c.id, c.code, c.title, c.credit_units, c.department, c.level,
           (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS student_count
    FROM courses c WHERE c.teacher_id = ? ORDER BY c.code
  `).all(teacher.id);
  res.json({ courses: rows });
});

// GET /api/teachers/me/courses/:courseId/roster - students enrolled in a course
router.get('/me/courses/:courseId/roster', authenticate, authorize('teacher'), (req, res) => {
  const teacher = getTeacherByUserId(req.user.id);
  if (!assertOwnsCourse(teacher.id, req.params.courseId, res)) return;

  const rows = db.prepare(`
    SELECT e.id AS enrollment_id, s.id AS student_id, s.matric_no, u.name, u.email,
           g.ca_score, g.exam_score, g.total, g.letter_grade
    FROM enrollments e
    JOIN students s ON e.student_id = s.id
    JOIN users u ON s.user_id = u.id
    LEFT JOIN grades g ON g.enrollment_id = e.id
    WHERE e.course_id = ?
    ORDER BY u.name
  `).all(req.params.courseId);

  res.json({ roster: rows });
});

// POST /api/teachers/me/enrollments/:enrollmentId/grade - upsert a grade
router.post('/me/enrollments/:enrollmentId/grade', authenticate, authorize('teacher'), (req, res) => {
  const teacher = getTeacherByUserId(req.user.id);
  const { ca_score, exam_score } = req.body;

  const enrollment = db.prepare(`
    SELECT e.*, c.teacher_id FROM enrollments e JOIN courses c ON e.course_id = c.id WHERE e.id = ?
  `).get(req.params.enrollmentId);

  if (!enrollment) return res.status(404).json({ error: 'Enrollment not found.' });
  if (enrollment.teacher_id !== teacher.id) {
    return res.status(403).json({ error: 'You do not teach this course.' });
  }

  const ca = Number(ca_score) || 0;
  const exam = Number(exam_score) || 0;
  const total = ca + exam;
  const letter = computeLetterGrade(total);

  const existing = db.prepare('SELECT id FROM grades WHERE enrollment_id = ?').get(enrollment.id);
  if (existing) {
    db.prepare(`
      UPDATE grades SET ca_score = ?, exam_score = ?, total = ?, letter_grade = ?, updated_at = datetime('now')
      WHERE enrollment_id = ?
    `).run(ca, exam, total, letter, enrollment.id);
  } else {
    db.prepare(`
      INSERT INTO grades (enrollment_id, ca_score, exam_score, total, letter_grade) VALUES (?, ?, ?, ?, ?)
    `).run(enrollment.id, ca, exam, total, letter);
  }

  res.json({ message: 'Grade saved.', total, letter_grade: letter });
});

// POST /api/teachers/me/courses/:courseId/attendance - mark attendance for a date
// body: { date: 'YYYY-MM-DD', records: [{ student_id, status }, ...] }
router.post('/me/courses/:courseId/attendance', authenticate, authorize('teacher'), (req, res) => {
  const teacher = getTeacherByUserId(req.user.id);
  if (!assertOwnsCourse(teacher.id, req.params.courseId, res)) return;

  const { date, records } = req.body;
  if (!date || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'date and a non-empty records array are required.' });
  }

  const upsert = db.prepare(`
    INSERT INTO attendance (course_id, student_id, date, status, marked_by)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(course_id, student_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by
  `);

  const runAll = db.transaction((items) => {
    for (const r of items) {
      upsert.run(req.params.courseId, r.student_id, date, r.status, teacher.id);
    }
  });

  try {
    runAll(records);
    res.json({ message: `Attendance saved for ${date}.`, count: records.length });
  } catch (err) {
    res.status(400).json({ error: 'Failed to save attendance.', details: err.message });
  }
});

// GET /api/teachers/me/courses/:courseId/attendance?date=YYYY-MM-DD
router.get('/me/courses/:courseId/attendance', authenticate, authorize('teacher'), (req, res) => {
  const teacher = getTeacherByUserId(req.user.id);
  if (!assertOwnsCourse(teacher.id, req.params.courseId, res)) return;

  const { date } = req.query;
  let rows;
  if (date) {
    rows = db.prepare(`
      SELECT a.student_id, a.status, u.name, s.matric_no
      FROM attendance a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE a.course_id = ? AND a.date = ?
      ORDER BY u.name
    `).all(req.params.courseId, date);
  } else {
    rows = db.prepare(`
      SELECT a.date, a.student_id, a.status, u.name, s.matric_no
      FROM attendance a
      JOIN students s ON a.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE a.course_id = ?
      ORDER BY a.date DESC, u.name
    `).all(req.params.courseId);
  }
  res.json({ attendance: rows });
});

module.exports = router;
