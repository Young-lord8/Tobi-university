const user = requireRole('admin');
let cachedStudents = [];
let cachedTeachers = [];
let cachedCourses = [];

document.getElementById('adminName').textContent = user.name;
document.getElementById('dateNow').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

document.querySelectorAll('.nav-item[data-section]').forEach((btn) => {
  btn.addEventListener('click', () => showSection(btn.dataset.section));
});
function showSection(name) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item[data-section]').forEach((b) => b.classList.remove('active'));
  document.getElementById(`sec-${name}`).classList.add('active');
  document.querySelector(`.nav-item[data-section="${name}"]`).classList.add('active');
}

function openModal(id) { document.getElementById(id).classList.add('show'); }
function closeModal(id) { document.getElementById(id).classList.remove('show'); }

function statCard(label, value, sub) {
  return `<div class="card stat-card"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub || ''}</div></div>`;
}
function pill(status) {
  const map = { paid: 'pill-ok', partial: 'pill-warn', unpaid: 'pill-danger' };
  return `<span class="pill ${map[status] || 'pill-navy'}">${status}</span>`;
}

async function init() {
  try {
    const [stats, students, teachers, courses, fees, timetable, announcements] = await Promise.all([
      api('/admin/stats'),
      api('/admin/students'),
      api('/admin/teachers'),
      api('/admin/courses'),
      api('/admin/fees'),
      api('/timetable'),
      api('/announcements'),
    ]);

    cachedStudents = students.students;
    cachedTeachers = teachers.teachers;
    cachedCourses = courses.courses;

    document.getElementById('overviewStats').innerHTML = `
      ${statCard('Students', stats.studentCount, 'Enrolled learners')}
      ${statCard('Teachers', stats.teacherCount, 'Faculty members')}
      ${statCard('Courses', stats.courseCount, 'Active offerings')}
      ${statCard('Outstanding Fees', fmtMoney(stats.outstanding), 'Across all students')}
    `;

    renderStudents(students.students);
    renderTeachers(teachers.teachers);
    renderCourses(courses.courses);
    renderFees(fees.fees);
    renderTimetable(timetable.timetable);
    renderAnnouncements(announcements.announcements);
    populateSelects();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function populateSelects() {
  const teacherOpts = `<option value="">Unassigned</option>` + cachedTeachers.map((t) => `<option value="${t.id}">${escapeHtml(t.name)}</option>`).join('');
  document.getElementById('cTeacher').innerHTML = teacherOpts;

  const studentOpts = cachedStudents.map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${s.matric_no})</option>`).join('');
  document.getElementById('fStudent').innerHTML = studentOpts;
  document.getElementById('ceStudent').innerHTML = studentOpts;

  document.getElementById('ttCourseSelect').innerHTML = cachedCourses.map((c) => `<option value="${c.id}">${c.code} — ${escapeHtml(c.title)}</option>`).join('');
}

// ---------- Students ----------
function renderStudents(rows) {
  const tbody = document.querySelector('#studentsTable tbody');
  tbody.innerHTML = rows.map((s) => `
    <tr>
      <td>${escapeHtml(s.name)}</td>
      <td>${escapeHtml(s.email)}</td>
      <td>${escapeHtml(s.matric_no)}</td>
      <td>${escapeHtml(s.department)}</td>
      <td>${s.level}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteStudent(${s.id})">Remove</button></td>
    </tr>`).join('');
  if (!rows.length) tbody.innerHTML = `<tr><td colspan="6" class="empty">No students yet.</td></tr>`;
}
async function createStudent() {
  const body = {
    name: document.getElementById('sName').value.trim(),
    email: document.getElementById('sEmail').value.trim(),
    password: document.getElementById('sPassword').value,
    department: document.getElementById('sDept').value.trim(),
    level: document.getElementById('sLevel').value,
  };
  if (!body.name || !body.email || !body.password) { toast('Name, email and password are required.', 'error'); return; }
  try {
    await api('/admin/students', { method: 'POST', body });
    toast('Student created.');
    closeModal('studentModal');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteStudent(id) {
  if (!confirm('Remove this student? This cannot be undone.')) return;
  try {
    await api(`/admin/students/${id}`, { method: 'DELETE' });
    toast('Student removed.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Teachers ----------
function renderTeachers(rows) {
  const tbody = document.querySelector('#teachersTable tbody');
  tbody.innerHTML = rows.map((t) => `
    <tr>
      <td>${escapeHtml(t.name)}</td>
      <td>${escapeHtml(t.email)}</td>
      <td>${escapeHtml(t.staff_id)}</td>
      <td>${escapeHtml(t.department)}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteTeacher(${t.id})">Remove</button></td>
    </tr>`).join('');
  if (!rows.length) tbody.innerHTML = `<tr><td colspan="5" class="empty">No teachers yet.</td></tr>`;
}
async function createTeacher() {
  const body = {
    name: document.getElementById('tName').value.trim(),
    email: document.getElementById('tEmail').value.trim(),
    password: document.getElementById('tPassword').value,
    department: document.getElementById('tDept').value.trim(),
  };
  if (!body.name || !body.email || !body.password) { toast('Name, email and password are required.', 'error'); return; }
  try {
    await api('/admin/teachers', { method: 'POST', body });
    toast('Teacher created.');
    closeModal('teacherModal');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteTeacher(id) {
  if (!confirm('Remove this teacher? This cannot be undone.')) return;
  try {
    await api(`/admin/teachers/${id}`, { method: 'DELETE' });
    toast('Teacher removed.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Courses ----------
function renderCourses(rows) {
  const tbody = document.querySelector('#coursesTable tbody');
  tbody.innerHTML = rows.map((c) => `
    <tr>
      <td><b>${c.code}</b></td>
      <td>${escapeHtml(c.title)}</td>
      <td>${c.credit_units}</td>
      <td>${c.teacher_name ? escapeHtml(c.teacher_name) : '<span class="muted">Unassigned</span>'}</td>
      <td>${c.level}</td>
      <td class="flex gap-8">
        <button class="btn btn-outline btn-sm" onclick="openCourseEnroll(${c.id})">Enroll student</button>
        <button class="btn btn-danger btn-sm" onclick="deleteCourse(${c.id})">Delete</button>
      </td>
    </tr>`).join('');
  if (!rows.length) tbody.innerHTML = `<tr><td colspan="6" class="empty">No courses yet.</td></tr>`;
}
async function createCourse() {
  const body = {
    code: document.getElementById('cCode').value.trim().toUpperCase(),
    title: document.getElementById('cTitle').value.trim(),
    credit_units: Number(document.getElementById('cUnits').value) || 3,
    department: document.getElementById('cDept').value.trim(),
    level: document.getElementById('cLevel').value,
    teacher_id: document.getElementById('cTeacher').value || null,
  };
  if (!body.code || !body.title) { toast('Code and title are required.', 'error'); return; }
  try {
    await api('/admin/courses', { method: 'POST', body });
    toast('Course created.');
    closeModal('courseModal');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteCourse(id) {
  if (!confirm('Delete this course? Enrollments, grades and attendance for it will also be removed.')) return;
  try {
    await api(`/admin/courses/${id}`, { method: 'DELETE' });
    toast('Course deleted.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
function openCourseEnroll(courseId) {
  document.getElementById('ceCourseId').value = courseId;
  openModal('courseEnrollModal');
}
async function submitCourseEnroll() {
  const courseId = document.getElementById('ceCourseId').value;
  const studentId = document.getElementById('ceStudent').value;
  if (!studentId) return;
  try {
    await api(`/admin/courses/${courseId}/enroll`, { method: 'POST', body: { student_id: Number(studentId) } });
    toast('Student enrolled.');
    closeModal('courseEnrollModal');
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Timetable ----------
function renderTimetable(rows) {
  const box = document.getElementById('timetableList');
  if (!rows.length) { box.innerHTML = `<div class="empty">No timetable slots added yet.</div>`; return; }
  const byDay = {};
  rows.forEach((r) => { (byDay[r.day_of_week] = byDay[r.day_of_week] || []).push(r); });
  box.innerHTML = Object.entries(byDay).map(([day, slots]) => `
    <div class="timeline-day">${day}</div>
    ${slots.map((s) => `
      <div class="slot-row">
        <div class="slot-time">${s.start_time}–${s.end_time}</div>
        <div style="flex:1"><b>${s.course_code}</b> — ${escapeHtml(s.course_title)}</div>
        <div class="muted">${escapeHtml(s.venue || 'TBA')}</div>
        <button class="btn btn-danger btn-sm" onclick="deleteTimetableSlot(${s.id})">Remove</button>
      </div>`).join('')}
  `).join('');
}
async function addTimetableSlot() {
  const body = {
    course_id: Number(document.getElementById('ttCourseSelect').value),
    day_of_week: document.getElementById('ttDay').value,
    start_time: document.getElementById('ttStart').value,
    end_time: document.getElementById('ttEnd').value,
    venue: document.getElementById('ttVenue').value.trim(),
  };
  if (!body.course_id || !body.start_time || !body.end_time) { toast('Course, start and end time are required.', 'error'); return; }
  try {
    await api('/timetable', { method: 'POST', body });
    toast('Timetable slot added.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteTimetableSlot(id) {
  try {
    await api(`/timetable/${id}`, { method: 'DELETE' });
    toast('Slot removed.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Fees ----------
function renderFees(rows) {
  const tbody = document.querySelector('#feesTable tbody');
  tbody.innerHTML = rows.map((f) => `
    <tr>
      <td>${escapeHtml(f.student_name)} <span class="muted">(${f.matric_no})</span></td>
      <td>${f.session}</td>
      <td>${f.semester}</td>
      <td>${fmtMoney(f.amount_due)}</td>
      <td>${fmtMoney(f.amount_paid)}</td>
      <td><b>${fmtMoney(f.amount_due - f.amount_paid)}</b></td>
      <td>${pill(f.status)}</td>
      <td><button class="btn btn-danger btn-sm" onclick="deleteFee(${f.id})">Delete</button></td>
    </tr>`).join('');
  if (!rows.length) tbody.innerHTML = `<tr><td colspan="8" class="empty">No fee records yet.</td></tr>`;
}
async function createFee() {
  const body = {
    student_id: Number(document.getElementById('fStudent').value),
    session: document.getElementById('fSession').value.trim(),
    semester: document.getElementById('fSemester').value,
    amount_due: Number(document.getElementById('fAmount').value),
    due_date: document.getElementById('fDue').value,
  };
  if (!body.student_id || !body.amount_due) { toast('Student and amount due are required.', 'error'); return; }
  try {
    await api('/admin/fees', { method: 'POST', body });
    toast('Fee record created.');
    closeModal('feeModal');
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteFee(id) {
  if (!confirm('Delete this fee record?')) return;
  try {
    await api(`/admin/fees/${id}`, { method: 'DELETE' });
    toast('Fee record deleted.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}

// ---------- Announcements ----------
function renderAnnouncements(rows) {
  const box = document.getElementById('announcementsList');
  box.innerHTML = rows.map((a) => `
    <div class="slot-row">
      <div style="flex:1">
        <div class="flex gap-8 between"><b>${escapeHtml(a.title)}</b>${pill(a.target_role)}</div>
        <div class="muted" style="font-size:13px; margin:4px 0;">${escapeHtml(a.content)}</div>
        <div class="muted" style="font-size:11.5px;">${escapeHtml(a.author_name || '')} · ${fmtDate(a.created_at)}</div>
      </div>
      <button class="btn btn-danger btn-sm" onclick="deleteAnnouncement(${a.id})">Delete</button>
    </div>`).join('') || `<div class="empty">No announcements yet.</div>`;
}
async function postAnnouncement() {
  const title = document.getElementById('annTitle').value.trim();
  const content = document.getElementById('annContent').value.trim();
  const target_role = document.getElementById('annAudience').value;
  if (!title || !content) { toast('Title and message are required.', 'error'); return; }
  try {
    await api('/announcements', { method: 'POST', body: { title, content, target_role } });
    toast('Announcement posted.');
    document.getElementById('annTitle').value = '';
    document.getElementById('annContent').value = '';
    init();
  } catch (err) { toast(err.message, 'error'); }
}
async function deleteAnnouncement(id) {
  try {
    await api(`/announcements/${id}`, { method: 'DELETE' });
    toast('Announcement deleted.');
    init();
  } catch (err) { toast(err.message, 'error'); }
}

init();
