# OneHash

A full-stack job portal for **Job Seekers** and **Employers**, built with Node.js, Express, SQLite (`node:sqlite`), and React (Vite).

## Features

- **Authentication & RBAC:** JWT authentication with `bcryptjs` password hashing, token revocation on logout, and separate Job Seeker and Employer roles.
- **Job Search & Filtering:** Keyword search plus filters for location, minimum salary slider, job type, and open/closed status.
- **Resume Management:** Secure `.pdf`, `.doc`, and `.docx` uploads (max 5 MB, signature-validated) and authorized employer downloads.
- **Application Lifecycle:** Duplicate-checked job applications with 5 tracked states (`applied`, `under_review`, `shortlisted`, `rejected`, `selected`).

## Tech Stack

- **Backend:** Node.js v24+, Express, `node:sqlite`, Zod, Multer, Helmet
- **Frontend:** React, Vite

## Setup & Run

**Prerequisites:** Node.js v24+

```bash
# 1. Start Backend (http://localhost:5000/api/v1)
cd backend
cp .env.example .env
npm install
npm run dev

# 2. Start Frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

On Windows, you can also run `start-onehash.bat` from the project root.

## Run Tests

```bash
cd backend
npm test
```

## API Overview (`/api/v1`)

| Group | Base Path | Highlights |
| --- | --- | --- |
| Health | `/health` | Service status check |
| Auth | `/auth` | Register, login, logout, current user, profile updates |
| Job Seeker | `/job-seeker` | Profile management and resume upload/download/delete |
| Employer | `/employer` | Company profile, posted jobs, candidate profiles & resumes |
| Jobs | `/jobs` | Public search/filter and employer CRUD + open/close status |
| Applications | `/applications` | Apply to open jobs, track applications, update statuses |
