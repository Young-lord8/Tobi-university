const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// GET /api/timetable - full timetable with course info
router.get('/', authenticate, (req, res) => {
  const rows = db.prepare(`
    SELECT t.id, t.day_of_week, t.start_time, t.end_time, t.venue,
           c.code AS course_code, c.title AS course_title, c.id AS course_id
    FROM timetable t
    JOIN courses c ON t.course_id = c.id
    ORDER BY
      CASE t.day_of_week
        WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3
        WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 WHEN 'Saturday' THEN 6
      END, t.start_time
  `).all();
  res.json({ timetable: rows });
});

// POST /api/timetable - admin only, add a slot
router.post('/', authenticate, authorize('admin'), (req, res) => {
  const { course_id, day_of_week, start_time, end_time, venue } = req.body;
  if (!course_id || !day_of_week || !start_time || !end_time) {
    return res.status(400).json({ error: 'course_id, day_of_week, start_time and end_time are required.' });
  }
  const info = db.prepare(
    'INSERT INTO timetable (course_id, day_of_week, start_time, end_time, venue) VALUES (?, ?, ?, ?, ?)'
  ).run(course_id, day_of_week, start_time, end_time, venue || 'TBA');
  res.status(201).json({ message: 'Timetable slot added.', id: info.lastInsertRowid });
});

// DELETE /api/timetable/:id - admin only
router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
  db.prepare('DELETE FROM timetable WHERE id = ?').run(req.params.id);
  res.json({ message: 'Timetable slot removed.' });
});

module.exports = router;
