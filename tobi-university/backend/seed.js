require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./config/db');
const { computeLetterGrade } = require('./utils/grade');

function upsertUser(name, email, password, role) {
  let user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (user) return user;
  const hashed = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)')
    .run(name, email, hashed, role);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
}

console.log('Seeding Tobi University Portal database...');

// --- Admin ---
const admin = upsertUser('Portal Administrator', 'admin@tobiuniversity.edu.ng', 'Admin@123', 'admin');
console.log('Admin login -> admin@tobiuniversity.edu.ng / Admin@123');

// --- Teacher ---
const teacherUser = upsertUser('Dr. Ada Nwosu', 'ada.nwosu@tobiuniversity.edu.ng', 'Teacher@123', 'teacher');
let teacher = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(teacherUser.id);
if (!teacher) {
  db.prepare('INSERT INTO teachers (user_id, staff_id, department) VALUES (?, ?, ?)')
    .run(teacherUser.id, 'STAFF/0001', 'Computer Science');
  teacher = db.prepare('SELECT * FROM teachers WHERE user_id = ?').get(teacherUser.id);
}
console.log('Teacher login -> ada.nwosu@tobiuniversity.edu.ng / Teacher@123');

// --- Student ---
const studentUser = upsertUser('Tobi Johnson', 'tobi.johnson@student.tobiuniversity.edu.ng', 'Student@123', 'student');
let student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(studentUser.id);
if (!student) {
  db.prepare('INSERT INTO students (user_id, matric_no, department, level) VALUES (?, ?, ?, ?)')
    .run(studentUser.id, 'TU/2026/0001', 'Computer Science', '200');
  student = db.prepare('SELECT * FROM students WHERE user_id = ?').get(studentUser.id);
}
console.log('Student login -> tobi.johnson@student.tobiuniversity.edu.ng / Student@123');

// --- Courses ---
const courseDefs = [
  ['CSC201', 'Data Structures & Algorithms', 3],
  ['CSC205', 'Computer Architecture', 3],
  ['CSC210', 'Database Systems', 3],
];
const courseIds = {};
for (const [code, title, units] of courseDefs) {
  let course = db.prepare('SELECT * FROM courses WHERE code = ?').get(code);
  if (!course) {
    const info = db.prepare(
      'INSERT INTO courses (code, title, credit_units, department, level, teacher_id) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(code, title, units, 'Computer Science', '200', teacher.id);
    courseIds[code] = info.lastInsertRowid;
  } else {
    courseIds[code] = course.id;
  }
}

// --- Enroll sample student in CSC201 and CSC210 ---
for (const code of ['CSC201', 'CSC210']) {
  const exists = db.prepare(
    'SELECT id FROM enrollments WHERE student_id = ? AND course_id = ?'
  ).get(student.id, courseIds[code]);
  if (!exists) {
    const info = db.prepare(
      'INSERT INTO enrollments (student_id, course_id, session, semester) VALUES (?, ?, ?, ?)'
    ).run(student.id, courseIds[code], '2025/2026', 'First');

    const enrollmentId = info.lastInsertRowid;
    const ca = 22, exam = 55;
    db.prepare(
      'INSERT INTO grades (enrollment_id, ca_score, exam_score, total, letter_grade) VALUES (?, ?, ?, ?, ?)'
    ).run(enrollmentId, ca, exam, ca + exam, computeLetterGrade(ca + exam));
  }
}

// --- Timetable ---
const ttExists = db.prepare('SELECT COUNT(*) AS n FROM timetable').get().n;
if (ttExists === 0) {
  db.prepare('INSERT INTO timetable (course_id, day_of_week, start_time, end_time, venue) VALUES (?, ?, ?, ?, ?)')
    .run(courseIds['CSC201'], 'Monday', '09:00', '11:00', 'LT1');
  db.prepare('INSERT INTO timetable (course_id, day_of_week, start_time, end_time, venue) VALUES (?, ?, ?, ?, ?)')
    .run(courseIds['CSC210'], 'Wednesday', '13:00', '15:00', 'LT2');
}

// --- Fees ---
const feeExists = db.prepare('SELECT COUNT(*) AS n FROM fees WHERE student_id = ?').get(student.id).n;
if (feeExists === 0) {
  db.prepare(`
    INSERT INTO fees (student_id, session, semester, amount_due, amount_paid, status, due_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(student.id, '2025/2026', 'First', 150000, 50000, 'partial', '2026-09-30');
}

// --- Announcement ---
const annExists = db.prepare('SELECT COUNT(*) AS n FROM announcements').get().n;
if (annExists === 0) {
  db.prepare('INSERT INTO announcements (title, content, author_id, target_role) VALUES (?, ?, ?, ?)')
    .run(
      'Welcome to Tobi University Portal',
      'We are excited to launch the new school portal for students, teachers, and staff. Please explore your dashboard.',
      admin.id,
      'all'
    );
}

console.log('Seeding complete!');
