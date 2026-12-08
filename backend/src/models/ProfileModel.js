const { getDb } = require('../db/connection');

function parseSkills(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapJobSeekerProfile(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    skills: parseSkills(row.skills),
    education: row.education,
    experience: row.experience,
    resumeUrl: row.resume_url,
    updatedAt: row.updated_at,
  };
}

function mapEmployerProfile(row) {
  if (!row) return null;
  return {
    userId: row.user_id,
    companyName: row.company_name,
    companyDescription: row.company_description,
    website: row.website,
    location: row.location,
    updatedAt: row.updated_at,
  };
}

const ProfileModel = {
  createJobSeekerProfile(userId, data = {}) {
    const db = getDb();
    db.prepare(`
      INSERT INTO job_seeker_profiles (user_id, skills, education, experience, resume_url)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      userId,
      JSON.stringify(data.skills || []),
      data.education || '',
      data.experience || '',
      data.resumeUrl || ''
    );
    return this.getJobSeekerProfile(userId);
  },

  getJobSeekerProfile(userId) {
    const db = getDb();
    const row = db.prepare('SELECT * FROM job_seeker_profiles WHERE user_id = ?').get(userId);
    return mapJobSeekerProfile(row);
  },

  updateJobSeekerProfile(userId, updates) {
    const db = getDb();
    const current = this.getJobSeekerProfile(userId);
    if (!current) return null;

    const next = {
      skills: updates.skills ?? current.skills,
      education: updates.education ?? current.education,
      experience: updates.experience ?? current.experience,
      resumeUrl: updates.resumeUrl ?? current.resumeUrl,
    };

    db.prepare(`
      UPDATE job_seeker_profiles
      SET skills = ?, education = ?, experience = ?, resume_url = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      JSON.stringify(next.skills),
      next.education,
      next.experience,
      next.resumeUrl,
      userId
    );

    return this.getJobSeekerProfile(userId);
  },

  createEmployerProfile(userId, data = {}) {
    const db = getDb();
    db.prepare(`
      INSERT INTO employer_profiles (user_id, company_name, company_description, website, location)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      userId,
      data.companyName || 'Unnamed Company',
      data.companyDescription || '',
      data.website || '',
      data.location || ''
    );
    return this.getEmployerProfile(userId);
  },

  getEmployerProfile(userId) {
    const db = getDb();
    const row = db.prepare('SELECT * FROM employer_profiles WHERE user_id = ?').get(userId);
    return mapEmployerProfile(row);
  },

  updateEmployerProfile(userId, updates) {
    const db = getDb();
    const current = this.getEmployerProfile(userId);
    if (!current) return null;

    const next = {
      companyName: updates.companyName ?? current.companyName,
      companyDescription: updates.companyDescription ?? current.companyDescription,
      website: updates.website ?? current.website,
      location: updates.location ?? current.location,
    };

    db.prepare(`
      UPDATE employer_profiles
      SET company_name = ?, company_description = ?, website = ?, location = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(
      next.companyName,
      next.companyDescription,
      next.website,
      next.location,
      userId
    );

    return this.getEmployerProfile(userId);
  },
};

module.exports = ProfileModel;
