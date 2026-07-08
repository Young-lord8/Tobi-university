const user = requireRole('teacher');
let myCourses = [];

document.getElementById('dateNow').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

document.querySelectorAll('.nav-item[data-section]').forEach((btn) => {
  btn.addEventListener('click', () => showSection(btn.dataset.section));
});
function showSection(name) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item[data-section]').forEach((b) => b.classList.remove('active'));
  document.getElementById(`sec-${name}`).classList.add('active');
  document.querySelector(`.nav-item[data-section="${name}"]`).classList.add('active');
  if (name === 'grades') loadRoster();
  if (name === 'attendance') loadAttendanceRoster();
}

function statCard(label, value, sub) {
  return `<div class="card stat-card"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub || ''}</div></div>`;
}
function pill(status) {
  const map = { paid: 'pill-ok', partial: 'pill-warn', unpaid: 'pill-danger', present: 'pill-ok', absent: 'pill-danger', late: 'pill-warn' };
  return `<span class="pill ${map[status] || 'pill-navy'}">${status}</span>`;
}

async function init() {
  try {
    const [profile, courses, timetable, announcements] = await Promise.all([
      api('/teachers/me'),
      api('/teachers/me/courses'),
      api('/timetable'),
      api('/announcements'),
    ]);

    document.getElementById('greeting').textContent = `Welcome back, ${profile.profile.name.split(' ')[0]}`;
    document.getElementById('staffId').textContent = profile.profile.staff_id;
    myCourses = courses.courses;

    const totalStudents = courses.courses.reduce((s, c) => s + c.student_count, 0);
    document.getElementById('overviewStats').innerHTML = `
      ${statCard('Courses Taught', courses.courses.length, profile.profile.department)}
      ${statCard('Total Students', totalStudents, 'Across all courses')}
      ${statCard('Announcements', announcements.announcements.length, 'Posted to portal')}
    `;

    document.getElementById('overviewCourses').innerHTML = courses.courses.map((c) => `
      <div class="slot-row">
        <div style="flex:1"><b>${c.code}</b> — ${escapeHtml(c.title)}</div>
        <div class="muted">${c.student_count} student(s)</div>
      </div>`).join('') || `<div class="empty">You have not been assigned any courses yet.</div>`;

    renderCoursesTable(courses.courses);
    populateCourseSelects(courses.courses);
    renderTimetable(timetable.timetable.filter((t) => myCourses.some((c) => c.id === t.course_id)));
    renderAnnouncements(announcements.announcements);
    renderProfile(profile.profile);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderCoursesTable(courses) {
  const tbody = document.querySelector('#coursesTable tbody');
  tbody.innerHTML = courses.map((c) => `
    <tr>
      <td><b>${c.code}</b></td>
      <td>${escapeHtml(c.title)}</td>
      <td>${c.credit_units}</td>
      <td>${c.student_count}</td>
      <td><button class="btn btn-outline btn-sm" onclick="showSection('grades'); document.getElementById('gradeCourseSelect').value=${c.id}; loadRoster();">Manage</button></td>
    </tr>`).join('');
  if (!courses.length) tbody.innerHTML = `<tr><td colspan="5" class="empty">No courses assigned yet. Contact the registrar.</td></tr>`;
}

function populateCourseSelects(courses) {
  const opts = courses.map((c) => `<option value="${c.id}">${c.code} — ${escapeHtml(c.title)}</option>`).join('');
  document.getElementById('gradeCourseSelect').innerHTML = opts || '<option disabled>No courses assigned</option>';
  document.getElementById('attCourseSelect').innerHTML = opts || '<option disabled>No courses assigned</option>';
  document.getElementById('attDate').value = new Date().toISOString().slice(0, 10);
}

async function loadRoster() {
  const courseId = document.getElementById('gradeCourseSelect').value;
  const tbody = document.querySelector('#rosterTable tbody');
  if (!courseId) { tbody.innerHTML = `<tr><td colspan="7" class="empty">Select a course above.</td></tr>`; return; }
  try {
    const { roster } = await api(`/teachers/me/courses/${courseId}/roster`);
    tbody.innerHTML = roster.map((r) => `
      <tr data-enrollment="${r.enrollment_id}">
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.matric_no)}</td>
        <td><input type="number" min="0" max="30" style="width:70px" class="ca-input" value="${r.ca_score ?? ''}" /></td>
        <td><input type="number" min="0" max="70" style="width:70px" class="exam-input" value="${r.exam_score ?? ''}" /></td>
        <td class="total-cell">${r.total ?? '—'}</td>
        <td class="grade-cell">${r.letter_grade ? pill(r.letter_grade) : '<span class="muted">—</span>'}</td>
        <td><button class="btn btn-primary btn-sm" onclick="saveGrade(${r.enrollment_id}, this)">Save</button></td>
      </tr>`).join('');
    if (!roster.length) tbody.innerHTML = `<tr><td colspan="7" class="empty">No students enrolled in this course yet.</td></tr>`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveGrade(enrollmentId, btnEl) {
  const row = btnEl.closest('tr');
  const ca = row.querySelector('.ca-input').value;
  const exam = row.querySelector('.exam-input').value;
  try {
    const result = await api(`/teachers/me/enrollments/${enrollmentId}/grade`, {
      method: 'POST', body: { ca_score: Number(ca), exam_score: Number(exam) },
    });
    row.querySelector('.total-cell').textContent = result.total;
    row.querySelector('.grade-cell').innerHTML = pill(result.letter_grade);
    toast('Grade saved.');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadAttendanceRoster() {
  const courseId = document.getElementById('attCourseSelect').value;
  const date = document.getElementById('attDate').value;
  const tbody = document.querySelector('#attendanceRosterTable tbody');
  if (!courseId) { tbody.innerHTML = `<tr><td colspan="3" class="empty">Select a course above.</td></tr>`; return; }
  try {
    const [{ roster }, existing] = await Promise.all([
      api(`/teachers/me/courses/${courseId}/roster`),
      api(`/teachers/me/courses/${courseId}/attendance?date=${date}`),
    ]);
    const existingMap = {};
    existing.attendance.forEach((a) => { existingMap[a.student_id] = a.status; });

    tbody.innerHTML = roster.map((r) => `
      <tr data-student="${r.student_id}">
        <td>${escapeHtml(r.name)}</td>
        <td>${escapeHtml(r.matric_no)}</td>
        <td>
          <select class="status-select">
            <option value="present" ${existingMap[r.student_id] === 'present' ? 'selected' : ''}>Present</option>
            <option value="absent" ${existingMap[r.student_id] === 'absent' ? 'selected' : ''}>Absent</option>
            <option value="late" ${existingMap[r.student_id] === 'late' ? 'selected' : ''}>Late</option>
          </select>
        </td>
      </tr>`).join('');
    if (!roster.length) tbody.innerHTML = `<tr><td colspan="3" class="empty">No students enrolled in this course yet.</td></tr>`;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function saveAttendance() {
  const courseId = document.getElementById('attCourseSelect').value;
  const date = document.getElementById('attDate').value;
  if (!courseId || !date) { toast('Choose a course and date first.', 'error'); return; }
  const records = [...document.querySelectorAll('#attendanceRosterTable tbody tr')].map((tr) => ({
    student_id: Number(tr.dataset.student),
    status: tr.querySelector('.status-select').value,
  }));
  if (!records.length) { toast('No students to mark.', 'error'); return; }
  try {
    await api(`/teachers/me/courses/${courseId}/attendance`, { method: 'POST', body: { date, records } });
    toast('Attendance saved.');
  } catch (err) {
    toast(err.message, 'error');
  }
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
    const { announcements } = await api('/announcements');
    renderAnnouncements(announcements);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderAnnouncements(rows) {
  const box = document.getElementById('announcementsList');
  box.innerHTML = rows.map((a) => `
    <div class="slot-row">
      <div>
        <div class="flex gap-8"><b>${escapeHtml(a.title)}</b>${pill(a.target_role)}</div>
        <div class="muted" style="font-size:13px; margin:4px 0;">${escapeHtml(a.content)}</div>
        <div class="muted" style="font-size:11.5px;">${escapeHtml(a.author_name || '')} · ${fmtDate(a.created_at)}</div>
      </div>
    </div>`).join('') || `<div class="empty">No announcements yet.</div>`;
}

function renderTimetable(rows) {
  const box = document.getElementById('timetableList');
  if (!rows.length) { box.innerHTML = `<div class="empty">No scheduled classes yet. Ask the registrar to add your timetable.</div>`; return; }
  const byDay = {};
  rows.forEach((r) => { (byDay[r.day_of_week] = byDay[r.day_of_week] || []).push(r); });
  box.innerHTML = Object.entries(byDay).map(([day, slots]) => `
    <div class="timeline-day">${day}</div>
    ${slots.map((s) => `
      <div class="slot-row">
        <div class="slot-time">${s.start_time}–${s.end_time}</div>
        <div style="flex:1"><b>${s.course_code}</b> — ${escapeHtml(s.course_title)}</div>
        <div class="muted">${escapeHtml(s.venue || 'TBA')}</div>
      </div>`).join('')}
  `).join('');
}

function renderProfile(p) {
  document.getElementById('profileBox').innerHTML = `
    <div class="field"><label>Full name</label><input value="${escapeHtml(p.name)}" disabled /></div>
    <div class="field"><label>Email</label><input value="${escapeHtml(p.email)}" disabled /></div>
    <div class="row-2">
      <div class="field"><label>Staff ID</label><input value="${escapeHtml(p.staff_id)}" disabled /></div>
      <div class="field"><label>Department</label><input value="${escapeHtml(p.department)}" disabled /></div>
    </div>
  `;
}

init();
