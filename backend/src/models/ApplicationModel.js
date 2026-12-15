const { getDb } = require('../db/connection');

const APPLICATION_STATUSES = [
  'applied',
  'under_review',
  'shortlisted',
  'rejected',
  'selected',
];

function parseSkills(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapApplication(row) {
  if (!row) return null;
  return {
    applicationId: row.application_id,
    jobId: row.job_id,
    seekerId: row.seeker_id,
    resumeUrl: row.resume_url,
    coverLetter: row.cover_letter,
    applicationStatus: row.application_status,
    appliedAt: row.applied_at,
    updatedAt: row.updated_at,
    job: row.job_title
      ? {
          jobId: row.job_id,
          jobTitle: row.job_title,
          location: row.job_location,
          jobType: row.job_type,
          status: row.job_status,
          companyName: row.company_name || null,
        }
      : undefined,
    applicant: row.applicant_name
      ? {
          id: row.seeker_id,
          name: row.applicant_name,
          email: row.applicant_email,
          skills: parseSkills(row.applicant_skills),
          education: row.applicant_education || '',
          experience: row.applicant_experience || '',
          resumeUrl: row.applicant_resume_url || row.resume_url || '',
        }
      : undefined,
  };
}

const ApplicationModel = {
  APPLICATION_STATUSES,

  create({ jobId, seekerId, resumeUrl = '', coverLetter = '' }) {
    const db = getDb();
    const result = db
      .prepare(`
        INSERT INTO applications (job_id, seeker_id, resume_url, cover_letter)
        VALUES (?, ?, ?, ?)
      `)
      .run(jobId, seekerId, resumeUrl.trim(), coverLetter.trim());

    return this.findById(Number(result.lastInsertRowid));
  },

  findById(applicationId) {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT
          a.*,
          j.job_title AS job_title,
          j.location AS job_location,
          j.job_type AS job_type,
          j.status AS job_status,
          j.employer_id AS job_employer_id,
          ep.company_name AS company_name,
          u.name AS applicant_name,
          u.email AS applicant_email,
          jsp.skills AS applicant_skills,
          jsp.education AS applicant_education,
          jsp.experience AS applicant_experience,
          jsp.resume_url AS applicant_resume_url
        FROM applications a
        JOIN jobs j ON j.job_id = a.job_id
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        JOIN users u ON u.id = a.seeker_id
        LEFT JOIN job_seeker_profiles jsp ON jsp.user_id = a.seeker_id
        WHERE a.application_id = ?
      `)
      .get(applicationId);

    if (!row) return null;
    const mapped = mapApplication(row);
    mapped.employerId = row.job_employer_id;
    return mapped;
  },

  findByJobAndSeeker(jobId, seekerId) {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM applications WHERE job_id = ? AND seeker_id = ?')
      .get(jobId, seekerId);
    return mapApplication(row);
  },

  listByJobSeeker(seekerId, { limit = 10, offset = 0 } = {}) {
    const db = getDb();
    const countRow = db
      .prepare('SELECT COUNT(*) AS total FROM applications WHERE seeker_id = ?')
      .get(seekerId);

    const rows = db
      .prepare(`
        SELECT
          a.*,
          j.job_title AS job_title,
          j.location AS job_location,
          j.job_type AS job_type,
          j.status AS job_status,
          ep.company_name AS company_name
        FROM applications a
        JOIN jobs j ON j.job_id = a.job_id
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        WHERE a.seeker_id = ?
        ORDER BY a.applied_at DESC, a.application_id DESC
        LIMIT ? OFFSET ?
      `)
      .all(seekerId, limit, offset);

    return {
      items: rows.map(mapApplication),
      total: countRow ? countRow.total : 0,
    };
  },

  listByJob(jobId, { limit = 20, offset = 0 } = {}) {
    const db = getDb();
    const countRow = db
      .prepare('SELECT COUNT(*) AS total FROM applications WHERE job_id = ?')
      .get(jobId);

    const rows = db
      .prepare(`
        SELECT
          a.*,
          u.name AS applicant_name,
          u.email AS applicant_email,
          jsp.skills AS applicant_skills,
          jsp.education AS applicant_education,
          jsp.experience AS applicant_experience,
          jsp.resume_url AS applicant_resume_url
        FROM applications a
        JOIN users u ON u.id = a.seeker_id
        LEFT JOIN job_seeker_profiles jsp ON jsp.user_id = a.seeker_id
        WHERE a.job_id = ?
        ORDER BY a.applied_at DESC, a.application_id DESC
        LIMIT ? OFFSET ?
      `)
      .all(jobId, limit, offset);

    return {
      items: rows.map(mapApplication),
      total: countRow ? countRow.total : 0,
    };
  },

  updateStatus(applicationId, applicationStatus) {
    const db = getDb();
    db.prepare(`
      UPDATE applications
      SET application_status = ?, updated_at = datetime('now')
      WHERE application_id = ?
    `).run(applicationStatus, applicationId);
    return this.findById(applicationId);
  },

  delete(applicationId) {
    const db = getDb();
    const result = db.prepare('DELETE FROM applications WHERE application_id = ?').run(applicationId);
    return result.changes > 0;
  },
};

module.exports = ApplicationModel;
