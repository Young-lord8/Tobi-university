const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('admin'));

// ---------- DASHBOARD STATS ----------
router.get('/stats', (req, res) => {
  const studentCount = db.prepare("SELECT COUNT(*) AS n FROM students").get().n;
  const teacherCount = db.prepare("SELECT COUNT(*) AS n FROM teachers").get().n;
  const courseCount = db.prepare("SELECT COUNT(*) AS n FROM courses").get().n;
  const outstanding = db.prepare(
    "SELECT COALESCE(SUM(amount_due - amount_paid), 0) AS n FROM fees WHERE status != 'paid'"
  ).get().n;
  res.json({ studentCount, teacherCount, courseCount, outstanding });
});

// ---------- STUDENTS ----------
router.get('/students', (req, res) => {
  const rows = db.prepare(`
    SELECT s.id, u.name, u.email, s.matric_no, s.department, s.level
    FROM students s JOIN users u ON s.user_id = u.id ORDER BY u.name
  `).all();
  res.json({ students: rows });
});

router.post('/students', (req, res) => {
  const { name, email, password, matric_no, department, level } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email and password are required.' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already in use.' });
  }
  const hashed = bcrypt.hashSync(password, 10);
  const tx = db.transaction(() => {
    const info = db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)')
      .run(name, email, hashed, 'student');
    const userId = info.lastInsertRowid;
    const matric = matric_no || `TU/${new Date().getFullYear()}/${String(userId).padStart(4, '0')}`;
    db.prepare('INSERT INTO students (user_id, matric_no, department, level) VALUES (?, ?, ?, ?)')
      .run(userId, matric, department || 'General Studies', level || '100');
    return userId;
  });
  const userId = tx();
  res.status(201).json({ message: 'Student created.', user_id: userId });
});

router.delete('/students/:id', (req, res) => {
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(student.user_id);
  res.json({ message: 'Student removed.' });
});

// ---------- TEACHERS ----------
router.get('/teachers', (req, res) => {
  const rows = db.prepare(`
    SELECT t.id, u.name, u.email, t.staff_id, t.department
    FROM teachers t JOIN users u ON t.user_id = u.id ORDER BY u.name
  `).all();
  res.json({ teachers: rows });
});

router.post('/teachers', (req, res) => {
  const { name, email, password, staff_id, department } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'name, email and password are required.' });
  }
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Email already in use.' });
  }
  const hashed = bcrypt.hashSync(password, 10);
  const tx = db.transaction(() => {
    const info = db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)')
      .run(name, email, hashed, 'teacher');
    const userId = info.lastInsertRowid;
    const staffId = staff_id || `STAFF/${String(userId).padStart(4, '0')}`;
    db.prepare('INSERT INTO teachers (user_id, staff_id, department) VALUES (?, ?, ?)')
      .run(userId, staffId, department || 'General Studies');
    return userId;
  });
  const userId = tx();
  res.status(201).json({ message: 'Teacher created.', user_id: userId });
});

router.delete('/teachers/:id', (req, res) => {
  const teacher = db.prepare('SELECT * FROM teachers WHERE id = ?').get(req.params.id);
  if (!teacher) return res.status(404).json({ error: 'Teacher not found.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(teacher.user_id);
  res.json({ message: 'Teacher removed.' });
});

// ---------- COURSES ----------
router.get('/courses', (req, res) => {
  const rows = db.prepare(`
    SELECT c.*, u.name AS teacher_name FROM courses c
    LEFT JOIN teachers t ON c.teacher_id = t.id
    LEFT JOIN users u ON t.user_id = u.id
    ORDER BY c.code
  `).all();
  res.json({ courses: rows });
});

router.post('/courses', (req, res) => {
  const { code, title, credit_units, department, level, teacher_id } = req.body;
  if (!code || !title) return res.status(400).json({ error: 'code and title are required.' });
  try {
    const info = db.prepare(`
      INSERT INTO courses (code, title, credit_units, department, level, teacher_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(code, title, credit_units || 3, department || 'General', level || '100', teacher_id || null);
    res.status(201).json({ message: 'Course created.', id: info.lastInsertRowid });
  } catch (err) {
    res.status(409).json({ error: 'A course with this code already exists.' });
  }
});

router.put('/courses/:id', (req, res) => {
  const { title, credit_units, department, level, teacher_id } = req.body;
  const course = db.prepare('SELECT * FROM courses WHERE id = ?').get(req.params.id);
  if (!course) return res.status(404).json({ error: 'Course not found.' });

  db.prepare(`
    UPDATE courses SET title = ?, credit_units = ?, department = ?, level = ?, teacher_id = ?
    WHERE id = ?
  `).run(
    title ?? course.title,
    credit_units ?? course.credit_units,
    department ?? course.department,
    level ?? course.level,
    teacher_id ?? course.teacher_id,
    req.params.id
  );
  res.json({ message: 'Course updated.' });
});

router.delete('/courses/:id', (req, res) => {
  db.prepare('DELETE FROM courses WHERE id = ?').run(req.params.id);
  res.json({ message: 'Course deleted.' });
});

router.post('/courses/:id/enroll', (req, res) => {
  const { student_id, session, semester } = req.body;
  if (!student_id) return res.status(400).json({ error: 'student_id is required.' });
  try {
    const info = db.prepare(`
      INSERT INTO enrollments (student_id, course_id, session, semester) VALUES (?, ?, ?, ?)
    `).run(student_id, req.params.id, session || '2025/2026', semester || 'First');
    res.status(201).json({ message: 'Student enrolled.', enrollment_id: info.lastInsertRowid });
  } catch (err) {
    res.status(409).json({ error: 'Student is already enrolled in this course for this term.' });
  }
});

// ---------- FEES ----------
router.get('/fees', (req, res) => {
  const rows = db.prepare(`
    SELECT f.*, u.name AS student_name, s.matric_no
    FROM fees f JOIN students s ON f.student_id = s.id JOIN users u ON s.user_id = u.id
    ORDER BY f.due_date DESC
  `).all();
  res.json({ fees: rows });
});

router.post('/fees', (req, res) => {
  const { student_id, session, semester, amount_due, due_date } = req.body;
  if (!student_id || !amount_due) {
    return res.status(400).json({ error: 'student_id and amount_due are required.' });
  }
  const info = db.prepare(`
    INSERT INTO fees (student_id, session, semester, amount_due, due_date) VALUES (?, ?, ?, ?, ?)
  `).run(student_id, session || '2025/2026', semester || 'First', amount_due, due_date || null);
  res.status(201).json({ message: 'Fee record created.', id: info.lastInsertRowid });
});

router.delete('/fees/:id', (req, res) => {
  db.prepare('DELETE FROM fees WHERE id = ?').run(req.params.id);
  res.json({ message: 'Fee record deleted.' });
});

module.exports = router;
