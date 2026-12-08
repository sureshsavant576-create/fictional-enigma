# OneHash — Full-Stack Job Portal

A full-stack job portal with two user roles (**Job Seeker** and **Employer**), built with a modular Node.js + Express + SQLite REST API backend and a clean React + Vite frontend.

## Project Structure

```
.
├── backend/
│   ├── .env.example           # Environment variable template
│   ├── package.json
│   ├── src/
│   │   ├── auth/              # Password hashing (bcrypt), JWT sign/verify, authenticate & requireRole
│   │   ├── config/            # Environment configuration
│   │   ├── controllers/       # HTTP request/response handlers
│   │   ├── db/                # SQLite connection, normalized schema.sql, migrate.js
│   │   ├── middleware/        # Centralized errorHandler, 404 handler, multer resume upload
│   │   ├── models/            # User, Profile, Job, Application, RevokedToken models
│   │   ├── routes/            # Versioned REST API routes (/api/v1)
│   │   ├── services/          # Business logic, ownership & RBAC checks
│   │   ├── utils/             # Custom AppError classes, Zod validator, asyncHandler, pagination
│   │   ├── app.js             # Express app factory
│   │   └── server.js          # HTTP server & graceful shutdown
│   └── tests/                 # Integration test suite (node:test + supertest)
└── frontend/
    ├── package.json
    ├── vite.config.js         # Proxies /api to http://localhost:5000
    └── src/
        ├── api/client.js      # Fetch API client with JWT handling
        ├── App.jsx            # Role-aware UI (Jobs, Applications, Employer Dashboard, Profile)
        └── styles.css         # Clean minimal styling
```

---

## Database Configuration

OneHash uses **SQLite** via Node.js built-in `node:sqlite` (`DatabaseSync`, Node 24+) with `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.

- **Schema**: `backend/src/db/schema.sql`
- **Tables**:
  - `users` (`id`, `name`, `email`, `password`, `role`, `created_at`, `updated_at`)
  - `job_seeker_profiles` (`user_id` FK → `users.id`, `skills`, `education`, `experience`, `resume_url`, `updated_at`)
  - `employer_profiles` (`user_id` FK → `users.id`, `company_name`, `company_description`, `website`, `location`, `updated_at`)
  - `jobs` (`job_id`, `employer_id` FK → `employer_profiles.user_id`, `job_title`, `description`, `required_skills`, `location`, `salary_range`, `job_type`, `status`, `created_at`, `updated_at`)
  - `applications` (`application_id`, `job_id` FK → `jobs.job_id`, `seeker_id` FK → `job_seeker_profiles.user_id`, `resume_url`, `cover_letter`, `application_status`, `applied_at`, `updated_at`, `UNIQUE (job_id, seeker_id)`)
  - `revoked_tokens` (`jti`, `user_id` FK → `users.id`, `expires_at`, `revoked_at`)

Initialize the database manually (also runs automatically on server startup):
```bash
cd backend
npm run db:init
```

---

## Environment Variables (`backend/.env.example`)

Copy `backend/.env.example` to `backend/.env` and adjust values for your environment:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=onehash-dev-secret-change-in-production
JWT_EXPIRES_IN=7d
DB_PATH=./data/onehash.db
CORS_ORIGIN=http://localhost:5173
```

> In `NODE_ENV=production`, `JWT_SECRET` must be explicitly overridden from the default.

---

## Project Setup Instructions

### Prerequisites
- **Node.js v24+** (uses built-in `node:sqlite` and `node:test`)

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run db:init
npm run dev
```
Backend API runs at `http://localhost:5000/api/v1`.

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173` and proxies `/api` requests to `http://localhost:5000`.

### 3. Run Backend Integration Tests
```bash
cd backend
npm test
```

---

## REST API Documentation (`/api/v1`)

### Response Envelope
- **Success**:
  ```json
  {
    "success": true,
    "data": {},
    "pagination": { "total": 10, "page": 1, "limit": 10, "totalPages": 1, "hasNextPage": false, "hasPrevPage": false }
  }
  ```
- **Error**:
  ```json
  {
    "success": false,
    "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed", "details": [] }
  }
  ```

### Authentication (`/auth`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Register `job_seeker` or `employer` (`name`, `email`, `password`, `role`, `companyName?`, `location?`) |
| `POST` | `/auth/login` | Public | Authenticate & receive JWT |
| `POST` | `/auth/logout` | Authenticated | Revoke current JWT (`jti` stored in `revoked_tokens`) |
| `GET` | `/auth/me` | Authenticated | Get current user & role profile |
| `PATCH` | `/auth/profile` | Authenticated | Update role-specific profile |

### Job Seeker (`/job-seeker`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/job-seeker/profile` | Job Seeker | Get personal profile (`skills`, `education`, `experience`, `resumeUrl`) |
| `PUT` / `PATCH` | `/job-seeker/profile` | Job Seeker | Create/update personal profile |
| `POST` | `/job-seeker/resume` | Job Seeker | Upload/replace resume (`multipart/form-data`, field `resume`, `.pdf`/`.doc`/`.docx`, max 5 MB) |
| `GET` | `/job-seeker/resume` | Job Seeker | View/download own resume (`?download=true` for attachment) |
| `DELETE` | `/job-seeker/resume` | Job Seeker | Delete uploaded resume & clear `resumeUrl` |

### Employer (`/employer`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/employer/profile` | Employer | Get company profile |
| `PUT` / `PATCH` | `/employer/profile` | Employer | Create/update company profile (`companyName`, `companyDescription`, `website`, `location`) |
| `GET` | `/employer/jobs` | Employer | List all jobs posted by authenticated employer |
| `GET` | `/employer/candidates/:seekerId` | Employer | View candidate profile (only if candidate applied to one of employer's jobs) |
| `GET` | `/employer/applications/:applicationId/resume` | Employer | Download/view applicant resume (`?download=true` for attachment) |

### Jobs (`/jobs`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/jobs` | Public | Browse/search/filter jobs (`search`, `q`, `title`, `skills`, `company`, `location`, `salary`, `jobType`, `status`, `sort=latest\|oldest`, `page`, `limit`) |
| `GET` | `/jobs/:id` | Public | Get job details |
| `GET` | `/jobs/employer/mine` | Employer | List employer's own jobs |
| `POST` | `/jobs` | Employer | Post a new job opening |
| `PATCH` | `/jobs/:id` | Employer (owner) | Edit an owned job posting |
| `PATCH` | `/jobs/:id/status` | Employer (owner) | Update job status (`open`, `closed`, `active`) |
| `DELETE` | `/jobs/:id` | Employer (owner) | Delete an owned job posting |

### Applications (`/applications`)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/applications/jobs/:jobId` | Job Seeker | Apply to an `open` job (auto-uses profile `resumeUrl` if omitted; prevents duplicates) |
| `GET` | `/applications/mine` | Job Seeker | List own submitted applications & statuses |
| `GET` | `/applications/:id` | Seeker or Job Owner | View/track a single application |
| `GET` | `/applications/jobs/:jobId` | Employer (owner) | List all applicants for an owned job |
| `PATCH` | `/applications/:id/status` | Employer (owner) | Update `applicationStatus` (`applied`, `under_review`, `shortlisted`, `rejected`, `selected`) |
| `PATCH` | `/applications/:id/shortlist` | Employer (owner) | Shortlist candidate (`shortlisted`) |

### Health
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Service health check |
