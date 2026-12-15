const { getDb } = require('../db/connection');

const JOB_TYPES = ['full_time', 'part_time', 'contract', 'internship', 'remote'];
const JOB_STATUSES = ['open', 'closed'];

function parseSkills(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function extractMaxSalary(salaryRange) {
  if (!salaryRange) return null;
  const matches = [...String(salaryRange).matchAll(/(\d[\d,]*)\s*(k)?/gi)];
  if (matches.length === 0) return null;
  const values = matches.map((m) => {
    const num = Number(m[1].replace(/,/g, ''));
    return m[2] ? num * 1000 : num < 1000 ? num * 1000 : num;
  });
  return Math.max(...values);
}

function mapJob(row) {
  if (!row) return null;
  return {
    jobId: row.job_id,
    employerId: row.employer_id,
    companyName: row.company_name || null,
    companyLocation: row.company_location || null,
    jobTitle: row.job_title,
    description: row.description,
    requiredSkills: parseSkills(row.required_skills),
    location: row.location,
    salaryRange: row.salary_range,
    jobType: row.job_type,
    status: row.status,
    applicationCount: typeof row.application_count === 'number' ? row.application_count : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const JobModel = {
  JOB_TYPES,
  JOB_STATUSES,

  create({
    employerId,
    jobTitle,
    description,
    requiredSkills = [],
    location,
    salaryRange = '',
    jobType,
  }) {
    const db = getDb();
    const result = db
      .prepare(`
        INSERT INTO jobs (
          employer_id, job_title, description, required_skills,
          location, salary_range, job_type
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        employerId,
        jobTitle.trim(),
        description.trim(),
        JSON.stringify(requiredSkills),
        location.trim(),
        salaryRange.trim(),
        jobType
      );

    return this.findById(Number(result.lastInsertRowid));
  },

  findById(jobId) {
    const db = getDb();
    const row = db
      .prepare(`
        SELECT
          j.*,
          ep.company_name,
          ep.location AS company_location,
          (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.job_id) AS application_count
        FROM jobs j
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        WHERE j.job_id = ?
      `)
      .get(jobId);
    return mapJob(row);
  },

  list({
    search,
    title,
    skills,
    company,
    location,
    salary,
    minSalary,
    jobType,
    status,
    employerId,
    sort = 'latest',
    limit = 10,
    offset = 0,
  } = {}) {
    const db = getDb();
    const conditions = [];
    const params = [];

    if (search && search.trim()) {
      conditions.push(
        "(j.job_title LIKE ? OR j.required_skills LIKE ? OR ep.company_name LIKE ? OR j.description LIKE ? OR j.location LIKE ? OR REPLACE(j.job_type, '_', ' ') LIKE ?)"
      );
      const pattern = `%${search.trim()}%`;
      params.push(pattern, pattern, pattern, pattern, pattern, pattern);
    }

    if (title && title.trim()) {
      conditions.push('j.job_title LIKE ?');
      params.push(`%${title.trim()}%`);
    }

    if (skills) {
      const skillList = Array.isArray(skills)
        ? skills
        : String(skills)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      for (const skill of skillList) {
        conditions.push('j.required_skills LIKE ?');
        params.push(`%${skill}%`);
      }
    }

    if (company && company.trim()) {
      conditions.push('ep.company_name LIKE ?');
      params.push(`%${company.trim()}%`);
    }

    if (location && location.trim()) {
      conditions.push('(j.location LIKE ? OR ep.location LIKE ?)');
      const locPattern = `%${location.trim()}%`;
      params.push(locPattern, locPattern);
    }

    if (salary && salary.trim()) {
      conditions.push('j.salary_range LIKE ?');
      params.push(`%${salary.trim()}%`);
    }

    if (jobType) {
      conditions.push('j.job_type = ?');
      params.push(jobType);
    }

    if (status) {
      conditions.push('j.status = ?');
      params.push(status);
    }

    if (employerId) {
      conditions.push('j.employer_id = ?');
      params.push(employerId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM jobs j
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        ${whereClause}
      `)
      .get(...params);

    const orderBy =
      sort === 'oldest'
        ? 'ORDER BY j.created_at ASC, j.job_id ASC'
        : 'ORDER BY j.created_at DESC, j.job_id DESC';

    if (minSalary !== undefined && minSalary !== null && Number(minSalary) > 0) {
      const threshold = Number(minSalary);
      const allRows = db
        .prepare(`
          SELECT
            j.*,
            ep.company_name,
            ep.location AS company_location,
            (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.job_id) AS application_count
          FROM jobs j
          LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
          ${whereClause}
          ${orderBy}
        `)
        .all(...params);

      const filtered = allRows.filter((row) => {
        const maxSal = extractMaxSalary(row.salary_range);
        return maxSal !== null && maxSal >= threshold;
      });

      return {
        items: filtered.slice(offset, offset + limit).map(mapJob),
        total: filtered.length,
      };
    }

    const rows = db
      .prepare(`
        SELECT
          j.*,
          ep.company_name,
          ep.location AS company_location,
          (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.job_id) AS application_count
        FROM jobs j
        LEFT JOIN employer_profiles ep ON ep.user_id = j.employer_id
        ${whereClause}
        ${orderBy}
        LIMIT ? OFFSET ?
      `)
      .all(...params, limit, offset);

    return {
      items: rows.map(mapJob),
      total: countRow ? countRow.total : 0,
    };
  },

  update(jobId, updates) {
    const db = getDb();
    const current = this.findById(jobId);
    if (!current) return null;

    const next = {
      jobTitle: updates.jobTitle ?? current.jobTitle,
      description: updates.description ?? current.description,
      requiredSkills: updates.requiredSkills ?? current.requiredSkills,
      location: updates.location ?? current.location,
      salaryRange: updates.salaryRange ?? current.salaryRange,
      jobType: updates.jobType ?? current.jobType,
      status: updates.status ?? current.status,
    };

    db.prepare(`
      UPDATE jobs
      SET job_title = ?, description = ?, required_skills = ?, location = ?,
          salary_range = ?, job_type = ?, status = ?, updated_at = datetime('now')
      WHERE job_id = ?
    `).run(
      next.jobTitle.trim(),
      next.description.trim(),
      JSON.stringify(next.requiredSkills),
      next.location.trim(),
      next.salaryRange.trim(),
      next.jobType,
      next.status,
      jobId
    );

    return this.findById(jobId);
  },

  delete(jobId) {
    const db = getDb();
    const result = db.prepare('DELETE FROM jobs WHERE job_id = ?').run(jobId);
    return result.changes > 0;
  },
};

module.exports = JobModel;
