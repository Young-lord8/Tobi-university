# Tobi University — Student & Staff Portal

A full-stack school portal for **Tobi University** with three roles — **Student**, **Teacher**, and **Admin (Registrar)** — covering login/registration, course enrollment, grades, attendance, fee/payment tracking, timetable, and announcements.

- **Frontend:** Plain HTML, CSS, and JavaScript (no build step, no framework)
- **Backend:** Node.js + Express
- **Database:** SQLite (via `better-sqlite3`) — a single file, no server to install
- **Auth:** JWT tokens + bcrypt password hashing

---

## 1. Requirements

- [Node.js](https://nodejs.org) v18 or newer (v22 recommended)
- npm (comes with Node.js)

## 2. Install & Run

```bash
cd backend
npm install          # installs express, better-sqlite3, bcryptjs, jsonwebtoken, cors, dotenv
cp .env.example .env # copy the environment template (edit JWT_SECRET for production)
npm run seed          # creates the database file and demo accounts (safe to re-run)
npm start              # starts the server on http://localhost:5000
```

Then open **http://localhost:5000** in your browser. The Express server also serves the frontend directly, so there's nothing else to run.

> For development with auto-restart on file changes: `npm run dev` (uses `nodemon`).

## 3. Demo accounts (created by `npm run seed`)

| Role    | Email                                          | Password     |
|---------|-------------------------------------------------|--------------|
| Admin   | admin@tobiuniversity.edu.ng                     | Admin@123    |
| Teacher | ada.nwosu@tobiuniversity.edu.ng                 | Teacher@123  |
| Student | tobi.johnson@student.tobiuniversity.edu.ng      | Student@123  |

You can also register new **student** or **teacher** accounts directly from the login page. Admin accounts must be created by an existing admin (Registrar Console → Teachers/Students do not apply — admins are seeded or added directly to the database).

## 4. Project structure

```
tobi-university/
├── backend/
│   ├── config/db.js         # SQLite schema & connection
│   ├── middleware/auth.js   # JWT auth + role-based access control
│   ├── routes/
│   │   ├── auth.js          # register / login
│   │   ├── students.js      # student profile, courses, grades, attendance, fees, timetable
│   │   ├── teachers.js      # teacher profile, roster, grade entry, attendance marking
│   │   ├── admin.js         # manage students, teachers, courses, fees
│   │   ├── courses.js       # shared course listing
│   │   ├── announcements.js # shared announcements feed
│   │   └── timetable.js     # shared timetable feed
│   ├── utils/grade.js       # CA + Exam → letter grade
│   ├── seed.js               # demo data seeder
│   └── server.js             # Express app entry point
└── frontend/
    ├── index.html    # login / register
    ├── student.html  # student dashboard
    ├── teacher.html  # teacher dashboard
    ├── admin.html    # registrar dashboard
    ├── css/style.css
    └── js/           # config.js (API helper) + one file per dashboard
```

## 5. Core features

- **Auth:** register/login as student or teacher; JWT-protected API; role-based route guards
- **Courses:** admin creates courses and assigns lecturers; students self-enroll
- **Grades:** teachers enter CA (0–30) + Exam (0–70) scores; letter grade computed automatically (A/B/C/D/E/F)
- **Attendance:** teachers mark present/absent/late per course per date; students see a per-course attendance summary
- **Fees:** admin creates fee records per student/session/semester; students make payments (simulated) against their balance; status auto-updates (unpaid → partial → paid)
- **Timetable:** admin schedules course slots by day/time/venue; students and teachers see their own filtered view
- **Announcements:** teachers and admins post announcements targeted at "everyone", "students only", or "teachers only"

## 6. Notes on the database

The SQLite file (`backend/tobi_university.db`) is created automatically the first time you run the seed script or start the server. To reset everything, stop the server and delete that file, then run `npm run seed` again.

## 7. Security notes for production use

- Replace `JWT_SECRET` in `.env` with a long random value and never commit it.
- Serve over HTTPS.
- Consider rate-limiting the `/api/auth/*` endpoints.
- The current "pay fee" endpoint simulates a payment for demo purposes — wire it up to a real payment gateway (e.g. Paystack/Flutterwave) before using it with real money.
