const express = require('express');
const db = require('../config/db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/courses - list all courses (with teacher name)
router.get('/', authenticate, (req, res) => {
  const courses = db.prepare(`
    SELECT c.id, c.code, c.title, c.credit_units, c.department, c.level,
           u.name AS teacher_name, c.teacher_id
    FROM courses c
    LEFT JOIN teachers t ON c.teacher_id = t.id
    LEFT JOIN users u ON t.user_id = u.id
    ORDER BY c.code
  `).all();
  res.json({ courses });
});

// GET /api/courses/:id
router.get('/:id', authenticate, (req, res) => {
  const course = db.prepare(`
    SELECT c.id, c.code, c.title, c.credit_units, c.department, c.level,
           u.name AS teacher_name, c.teacher_id
    FROM courses c
    LEFT JOIN teachers t ON c.teacher_id = t.id
    LEFT JOIN users u ON t.user_id = u.id
    WHERE c.id = ?
  `).get(req.params.id);

  if (!course) return res.status(404).json({ error: 'Course not found.' });
  res.json({ course });
});

module.exports = router;
