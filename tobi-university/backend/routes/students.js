const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

function getStudentByUserId(userId) {
  return db.prepare('SELECT * FROM students WHERE user_id = ?').get(userId);
}

// GET /api/students/me - profile
router.get('/me', authenticate, authorize('student'), (req, res) => {
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, s.matric_no, s.department, s.level
    FROM students s JOIN users u ON s.user_id = u.id
    WHERE u.id = ?
  `).get(req.user.id);
  if (!row) return res.status(404).json({ error: 'Student profile not found.' });
  res.json({ profile: row });
});

// GET /api/students/me/courses - enrolled courses
router.get('/me/courses', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const rows = db.prepare(`
    SELECT e.id AS enrollment_id, c.id AS course_id, c.code, c.title, c.credit_units,
           e.session, e.semester, u.name AS teacher_name
    FROM enrollments e
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN teachers t ON c.teacher_id = t.id
    LEFT JOIN users u ON t.user_id = u.id
    WHERE e.student_id = ?
    ORDER BY c.code
  `).all(student.id);
  res.json({ courses: rows });
});

// POST /api/students/me/enroll - self-enroll into a course
router.post('/me/enroll', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const { course_id, session, semester } = req.body;
  if (!course_id) return res.status(400).json({ error: 'course_id is required.' });

  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(course_id);
  if (!course) return res.status(404).json({ error: 'Course not found.' });

  try {
    const info = db.prepare(
      'INSERT INTO enrollments (student_id, course_id, session, semester) VALUES (?, ?, ?, ?)'
    ).run(student.id, course_id, session || '2025/2026', semester || 'First');
    res.status(201).json({ message: 'Enrolled successfully.', enrollment_id: info.lastInsertRowid });
  } catch (err) {
    res.status(409).json({ error: 'You are already enrolled in this course for this session/semester.' });
  }
});

// GET /api/students/me/grades - grades across all enrollments
router.get('/me/grades', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const rows = db.prepare(`
    SELECT c.code, c.title, c.credit_units, g.ca_score, g.exam_score, g.total, g.letter_grade,
           e.session, e.semester
    FROM enrollments e
    JOIN courses c ON e.course_id = c.id
    LEFT JOIN grades g ON g.enrollment_id = e.id
    WHERE e.student_id = ?
    ORDER BY c.code
  `).all(student.id);
  res.json({ grades: rows });
});

// GET /api/students/me/attendance
router.get('/me/attendance', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const rows = db.prepare(`
    SELECT a.date, a.status, c.code, c.title
    FROM attendance a
    JOIN courses c ON a.course_id = c.id
    WHERE a.student_id = ?
    ORDER BY a.date DESC
  `).all(student.id);

  const summary = {};
  for (const r of rows) {
    if (!summary[r.code]) summary[r.code] = { present: 0, absent: 0, late: 0, total: 0 };
    summary[r.code][r.status] += 1;
    summary[r.code].total += 1;
  }

  res.json({ attendance: rows, summary });
});

// GET /api/students/me/fees
router.get('/me/fees', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const rows = db.prepare(`
    SELECT id, session, semester, amount_due, amount_paid, status, due_date
    FROM fees WHERE student_id = ? ORDER BY due_date DESC
  `).all(student.id);
  res.json({ fees: rows });
});

// POST /api/students/me/fees/:id/pay - simulate a payment
router.post('/me/fees/:id/pay', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const fee = db.prepare('SELECT * FROM fees WHERE id = ? AND student_id = ?').get(req.params.id, student.id);
  if (!fee) return res.status(404).json({ error: 'Fee record not found.' });

  const { amount, reference } = req.body;
  const payAmount = Number(amount);
  if (!payAmount || payAmount <= 0) {
    return res.status(400).json({ error: 'A valid payment amount is required.' });
  }

  const payTx = db.transaction(() => {
    db.prepare('INSERT INTO payments (fee_id, amount, reference) VALUES (?, ?, ?)')
      .run(fee.id, payAmount, reference || `PAY-${Date.now()}`);

    const newPaid = fee.amount_paid + payAmount;
    const status = newPaid >= fee.amount_due ? 'paid' : (newPaid > 0 ? 'partial' : 'unpaid');

    db.prepare('UPDATE fees SET amount_paid = ?, status = ? WHERE id = ?')
      .run(newPaid, status, fee.id);

    return { newPaid, status };
  });

  const result = payTx();
  res.json({ message: 'Payment recorded.', amount_paid: result.newPaid, status: result.status });
});

// GET /api/students/me/timetable - personal timetable based on enrolled courses
router.get('/me/timetable', authenticate, authorize('student'), (req, res) => {
  const student = getStudentByUserId(req.user.id);
  if (!student) return res.status(404).json({ error: 'Student profile not found.' });

  const rows = db.prepare(`
    SELECT t.day_of_week, t.start_time, t.end_time, t.venue, c.code, c.title
    FROM timetable t
    JOIN courses c ON t.course_id = c.id
    JOIN enrollments e ON e.course_id = c.id
    WHERE e.student_id = ?
    ORDER BY
      CASE t.day_of_week
        WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
        WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6
      END, t.start_time
  `).all(student.id);
  res.json({ timetable: rows });
});

module.exports = router;
