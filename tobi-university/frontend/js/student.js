const user = requireRole('student');
let allCourses = [];
let myCourses = [];

document.getElementById('dateNow').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

// ---------- Navigation ----------
document.querySelectorAll('.nav-item[data-section]').forEach((btn) => {
  btn.addEventListener('click', () => showSection(btn.dataset.section));
});
function showSection(name) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item[data-section]').forEach((b) => b.classList.remove('active'));
  document.getElementById(`sec-${name}`).classList.add('active');
  document.querySelector(`.nav-item[data-section="${name}"]`).classList.add('active');
}

// ---------- Load everything ----------
async function init() {
  try {
    const [profile, courses, grades, attendance, fees, timetable, announcements, all] = await Promise.all([
      api('/students/me'),
      api('/students/me/courses'),
      api('/students/me/grades'),
      api('/students/me/attendance'),
      api('/students/me/fees'),
      api('/students/me/timetable'),
      api('/announcements'),
      api('/courses'),
    ]);

    document.getElementById('greeting').textContent = `Welcome back, ${profile.profile.name.split(' ')[0]}`;
    document.getElementById('matricNo').textContent = profile.profile.matric_no;

    myCourses = courses.courses;
    allCourses = all.courses;

    renderOverview(profile.profile, courses.courses, fees.fees, announcements.announcements);
    renderCourses(courses.courses);
    renderGrades(grades.grades);
    renderAttendance(attendance.attendance, attendance.summary);
    renderFees(fees.fees);
    renderTimetable(timetable.timetable);
    renderAnnouncements(announcements.announcements);
    renderProfile(profile.profile);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderOverview(profile, courses, fees, announcements) {
  const outstanding = fees.reduce((sum, f) => sum + (f.amount_due - f.amount_paid), 0);
  document.getElementById('overviewStats').innerHTML = `
    ${statCard('Enrolled Courses', courses.length, profile.department)}
    ${statCard('Level', profile.level, profile.department)}
    ${statCard('Outstanding Fees', fmtMoney(outstanding), outstanding > 0 ? 'Payment required' : 'All settled')}
    ${statCard('Announcements', announcements.length, 'Recent updates')}
  `;

  const feesBox = document.getElementById('overviewFees');
  const unpaid = fees.filter((f) => f.status !== 'paid');
  feesBox.innerHTML = unpaid.length ? unpaid.map((f) => `
    <div class="slot-row">
      <div style="flex:1">
        <div><b>${f.session} — ${f.semester} Semester</b></div>
        <div class="muted" style="font-size:12px;">Due ${fmtDate(f.due_date)}</div>
      </div>
      <div style="text-align:right">
        <div>${fmtMoney(f.amount_due - f.amount_paid)}</div>
        ${pill(f.status)}
      </div>
    </div>`).join('') : `<div class="empty">No outstanding balance 🎉</div>`;

  const annBox = document.getElementById('overviewAnnouncements');
  annBox.innerHTML = announcements.slice(0, 3).map((a) => `
    <div class="slot-row">
      <div>
        <div><b>${escapeHtml(a.title)}</b></div>
        <div class="muted" style="font-size:12.5px;">${escapeHtml(a.content).slice(0, 90)}${a.content.length > 90 ? '…' : ''}</div>
      </div>
    </div>`).join('') || `<div class="empty">Nothing posted yet.</div>`;
}

function statCard(label, value, sub) {
  return `<div class="card stat-card"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub || ''}</div></div>`;
}
function pill(status) {
  const map = { paid: 'pill-ok', partial: 'pill-warn', unpaid: 'pill-danger', present: 'pill-ok', absent: 'pill-danger', late: 'pill-warn' };
  return `<span class="pill ${map[status] || 'pill-navy'}">${status}</span>`;
}

function renderCourses(courses) {
  const tbody = document.querySelector('#coursesTable tbody');
  tbody.innerHTML = courses.map((c) => `
    <tr>
      <td><b>${c.code}</b></td>
      <td>${escapeHtml(c.title)}</td>
      <td>${c.credit_units}</td>
      <td>${c.teacher_name ? escapeHtml(c.teacher_name) : '<span class="muted">Unassigned</span>'}</td>
      <td>${c.session} · ${c.semester}</td>
    </tr>`).join('') || '';
  if (!courses.length) tbody.innerHTML = `<tr><td colspan="5" class="empty">You are not enrolled in any courses yet.</td></tr>`;
}

function renderGrades(grades) {
  const tbody = document.querySelector('#gradesTable tbody');
  tbody.innerHTML = grades.map((g) => `
    <tr>
      <td><b>${g.code}</b></td>
      <td>${escapeHtml(g.title)}</td>
      <td>${g.credit_units}</td>
      <td>${g.ca_score ?? '—'}</td>
      <td>${g.exam_score ?? '—'}</td>
      <td>${g.total ?? '—'}</td>
      <td>${g.letter_grade ? `<span class="pill pill-navy">${g.letter_grade}</span>` : '<span class="muted">Not graded</span>'}</td>
    </tr>`).join('');
  if (!grades.length) tbody.innerHTML = `<tr><td colspan="7" class="empty">No grades recorded yet.</td></tr>`;
}

function renderAttendance(rows, summary) {
  const statsBox = document.getElementById('attendanceSummary');
  const codes = Object.keys(summary);
  statsBox.innerHTML = codes.map((code) => {
    const s = summary[code];
    const pct = s.total ? Math.round((s.present / s.total) * 100) : 0;
    return statCard(code, `${pct}%`, `${s.present} present · ${s.absent} absent · ${s.late} late`);
  }).join('') || `<div class="empty">No attendance records yet.</div>`;

  const tbody = document.querySelector('#attendanceTable tbody');
  tbody.innerHTML = rows.map((r) => `
    <tr><td>${fmtDate(r.date)}</td><td>${r.code} — ${escapeHtml(r.title)}</td><td>${pill(r.status)}</td></tr>
  `).join('');
  if (!rows.length) tbody.innerHTML = `<tr><td colspan="3" class="empty">No attendance records yet.</td></tr>`;
}

function renderFees(fees) {
  const tbody = document.querySelector('#feesTable tbody');
  tbody.innerHTML = fees.map((f) => {
    const balance = f.amount_due - f.amount_paid;
    return `
    <tr>
      <td>${f.session}</td>
      <td>${f.semester}</td>
      <td>${fmtMoney(f.amount_due)}</td>
      <td>${fmtMoney(f.amount_paid)}</td>
      <td><b>${fmtMoney(balance)}</b></td>
      <td>${pill(f.status)}</td>
      <td>${balance > 0 ? `<button class="btn btn-brass btn-sm" onclick="openPayModal(${f.id}, ${balance})">Pay</button>` : ''}</td>
    </tr>`;
  }).join('');
  if (!fees.length) tbody.innerHTML = `<tr><td colspan="7" class="empty">No fee records yet.</td></tr>`;
}

function renderTimetable(rows) {
  const box = document.getElementById('timetableList');
  if (!rows.length) { box.innerHTML = `<div class="empty">Your timetable will appear once you're enrolled in scheduled courses.</div>`; return; }
  const byDay = {};
  rows.forEach((r) => { (byDay[r.day_of_week] = byDay[r.day_of_week] || []).push(r); });
  box.innerHTML = Object.entries(byDay).map(([day, slots]) => `
    <div class="timeline-day">${day}</div>
    ${slots.map((s) => `
      <div class="slot-row">
        <div class="slot-time">${s.start_time}–${s.end_time}</div>
        <div style="flex:1"><b>${s.code}</b> — ${escapeHtml(s.title)}</div>
        <div class="muted">${escapeHtml(s.venue || 'TBA')}</div>
      </div>`).join('')}
  `).join('');
}

function renderAnnouncements(rows) {
  const box = document.getElementById('announcementsList');
  box.innerHTML = rows.map((a) => `
    <div class="slot-row">
      <div>
        <div class="flex gap-8"><b>${escapeHtml(a.title)}</b>${pill(a.target_role)}</div>
        <div class="muted" style="font-size:13px; margin:4px 0;">${escapeHtml(a.content)}</div>
        <div class="muted" style="font-size:11.5px;">${escapeHtml(a.author_name || 'Registrar')} · ${fmtDate(a.created_at)}</div>
      </div>
    </div>`).join('') || `<div class="empty">No announcements yet.</div>`;
}

function renderProfile(p) {
  document.getElementById('profileBox').innerHTML = `
    <div class="field"><label>Full name</label><input value="${escapeHtml(p.name)}" disabled /></div>
    <div class="field"><label>Email</label><input value="${escapeHtml(p.email)}" disabled /></div>
    <div class="row-2">
      <div class="field"><label>Matric No.</label><input value="${escapeHtml(p.matric_no)}" disabled /></div>
      <div class="field"><label>Level</label><input value="${escapeHtml(p.level)}" disabled /></div>
    </div>
    <div class="field"><label>Department</label><input value="${escapeHtml(p.department)}" disabled /></div>
  `;
}

// ---------- Enroll modal ----------
function openEnrollModal() {
  const enrolledIds = new Set(myCourses.map((c) => c.course_id));
  const available = allCourses.filter((c) => !enrolledIds.has(c.id));
  const select = document.getElementById('enrollCourseSelect');
  select.innerHTML = available.map((c) => `<option value="${c.id}">${c.code} — ${escapeHtml(c.title)}</option>`).join('')
    || `<option disabled>No further courses available</option>`;
  document.getElementById('enrollModal').classList.add('show');
}
function closeEnrollModal() { document.getElementById('enrollModal').classList.remove('show'); }

async function submitEnroll() {
  const courseId = document.getElementById('enrollCourseSelect').value;
  if (!courseId) return;
  try {
    await api('/students/me/enroll', { method: 'POST', body: { course_id: Number(courseId) } });
    toast('Enrolled successfully.');
    closeEnrollModal();
    init();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ---------- Pay fee modal (simple prompt-based flow) ----------
function openPayModal(feeId, balance) {
  const amount = prompt(`Enter amount to pay (balance: ${fmtMoney(balance)}):`, balance);
  if (amount === null) return;
  const num = Number(amount);
  if (!num || num <= 0) { toast('Enter a valid amount.', 'error'); return; }
  payFee(feeId, num);
}
async function payFee(feeId, amount) {
  try {
    await api(`/students/me/fees/${feeId}/pay`, { method: 'POST', body: { amount } });
    toast('Payment recorded successfully.');
    init();
  } catch (err) {
    toast(err.message, 'error');
  }
}

init();
