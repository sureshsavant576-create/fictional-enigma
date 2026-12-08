PRAGMA foreign_keys = ON;

-- ============================================================================
-- 1. Users
--    Core authentication & identity table for Job Seekers and Employers.
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  email TEXT NOT NULL UNIQUE CHECK (instr(email, '@') > 1),
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('job_seeker', 'employer')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 2. Job Seeker Profiles (1:1 with users where role = 'job_seeker')
-- ============================================================================
CREATE TABLE IF NOT EXISTS job_seeker_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  skills TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(skills)),
  education TEXT NOT NULL DEFAULT '',
  experience TEXT NOT NULL DEFAULT '',
  resume_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 3. Employer Profiles (1:1 with users where role = 'employer')
-- ============================================================================
CREATE TABLE IF NOT EXISTS employer_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL CHECK (length(trim(company_name)) >= 1),
  company_description TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 4. Jobs (N:1 with employer_profiles)
--    Referencing employer_profiles(user_id) enforces that only employers
--    with a valid employer profile can own job postings.
-- ============================================================================
CREATE TABLE IF NOT EXISTS jobs (
  job_id INTEGER PRIMARY KEY AUTOINCREMENT,
  employer_id INTEGER NOT NULL REFERENCES employer_profiles(user_id) ON DELETE CASCADE,
  job_title TEXT NOT NULL CHECK (length(trim(job_title)) >= 3),
  description TEXT NOT NULL CHECK (length(trim(description)) >= 10),
  required_skills TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(required_skills)),
  location TEXT NOT NULL CHECK (length(trim(location)) >= 2),
  salary_range TEXT NOT NULL DEFAULT '',
  job_type TEXT NOT NULL CHECK (
    job_type IN ('full_time', 'part_time', 'contract', 'internship', 'remote')
  ),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============================================================================
-- 5. Applications (N:1 with jobs, N:1 with job_seeker_profiles)
--    Referencing job_seeker_profiles(user_id) enforces that only job seekers
--    can submit applications. UNIQUE (job_id, seeker_id) prevents duplicates.
-- ============================================================================
CREATE TABLE IF NOT EXISTS applications (
  application_id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
  seeker_id INTEGER NOT NULL REFERENCES job_seeker_profiles(user_id) ON DELETE CASCADE,
  resume_url TEXT NOT NULL DEFAULT '',
  cover_letter TEXT NOT NULL DEFAULT '',
  application_status TEXT NOT NULL DEFAULT 'applied' CHECK (
    application_status IN ('applied', 'under_review', 'shortlisted', 'rejected', 'selected')
  ),
  applied_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  CONSTRAINT uq_applications_job_seeker UNIQUE (job_id, seeker_id)
);

-- ============================================================================
-- Indexes for common query patterns
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_employer_profiles_company_name ON employer_profiles(company_name);

CREATE INDEX IF NOT EXISTS idx_jobs_employer_id ON jobs(employer_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status_created_at ON jobs(status, created_at DESC, job_id DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_status_type_created ON jobs(status, job_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_job_title ON jobs(job_title);
CREATE INDEX IF NOT EXISTS idx_jobs_job_type ON jobs(job_type);
CREATE INDEX IF NOT EXISTS idx_jobs_location ON jobs(location);

CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id);
CREATE INDEX IF NOT EXISTS idx_applications_seeker_id ON applications(seeker_id);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(application_status);

-- ============================================================================
-- 6. Revoked Tokens (for secure server-side logout)
-- ============================================================================
CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  revoked_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires_at ON revoked_tokens(expires_at);
