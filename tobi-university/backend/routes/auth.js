const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const router = express.Router();

function signToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET || 'dev_secret_change_me',
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { name, email, password, role, department, level, matric_no, staff_id } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'name, email, password and role are required.' });
  }
  if (!['student', 'teacher', 'admin'].includes(role)) {
    return res.status(400).json({ error: 'role must be student, teacher, or admin.' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const hashed = bcrypt.hashSync(password, 10);

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)'
  );

  const createUserAndProfile = db.transaction(() => {
    const info = insertUser.run(name, email, hashed, role);
    const userId = info.lastInsertRowid;

    if (role === 'student') {
      const matric = matric_no || `TU/${new Date().getFullYear()}/${String(userId).padStart(4, '0')}`;
      db.prepare(
        'INSERT INTO students (user_id, matric_no, department, level) VALUES (?, ?, ?, ?)'
      ).run(userId, matric, department || 'General Studies', level || '100');
    } else if (role === 'teacher') {
      const staffId = staff_id || `STAFF/${String(userId).padStart(4, '0')}`;
      db.prepare(
        'INSERT INTO teachers (user_id, staff_id, department) VALUES (?, ?, ?)'
      ).run(userId, staffId, department || 'General Studies');
    }

    return userId;
  });

  try {
    const userId = createUserAndProfile();
    const user = db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(userId);
    const token = signToken(user);
    res.status(201).json({ message: 'Registration successful.', token, user });
  } catch (err) {
    res.status(500).json({ error: 'Registration failed.', details: err.message });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  const token = signToken(user);
  const { password: _pw, ...safeUser } = user;
  res.json({ message: 'Login successful.', token, user: safeUser });
});

module.exports = router;
