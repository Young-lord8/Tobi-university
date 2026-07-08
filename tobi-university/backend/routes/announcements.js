const express = require('express');
const db = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// GET /api/announcements - announcements targeted at the user's role or 'all'
router.get('/', authenticate, (req, res) => {
  const rows = db.prepare(`
    SELECT a.id, a.title, a.content, a.target_role, a.created_at, u.name AS author_name
    FROM announcements a
    LEFT JOIN users u ON a.author_id = u.id
    WHERE a.target_role = 'all' OR a.target_role = ?
    ORDER BY a.created_at DESC
  `).all(req.user.role);
  res.json({ announcements: rows });
});

// POST /api/announcements - teachers and admins can post
router.post('/', authenticate, authorize('teacher', 'admin'), (req, res) => {
  const { title, content, target_role } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: 'title and content are required.' });
  }
  const role = ['all', 'student', 'teacher'].includes(target_role) ? target_role : 'all';

  const info = db.prepare(
    'INSERT INTO announcements (title, content, author_id, target_role) VALUES (?, ?, ?, ?)'
  ).run(title, content, req.user.id, role);

  res.status(201).json({ message: 'Announcement posted.', id: info.lastInsertRowid });
});

// DELETE /api/announcements/:id - admin only
router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
  db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
  res.json({ message: 'Announcement deleted.' });
});

module.exports = router;
