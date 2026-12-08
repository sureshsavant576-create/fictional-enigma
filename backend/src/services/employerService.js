const fs = require('node:fs');
const path = require('node:path');
const { getDb } = require('../db/connection');
const ProfileModel = require('../models/ProfileModel');
const UserModel = require('../models/UserModel');
const ApplicationModel = require('../models/ApplicationModel');
const { RESUME_UPLOAD_DIR } = require('../middleware/upload');
const { ForbiddenError, NotFoundError } = require('../utils/errors');

const employerService = {
  getProfile(userId) {
    const profile = ProfileModel.getEmployerProfile(userId);
    if (!profile) {
      throw new NotFoundError('Employer profile not found');
    }
    return profile;
  },

  upsertProfile(userId, payload) {
    const existing = ProfileModel.getEmployerProfile(userId);
    if (!existing) {
      return ProfileModel.createEmployerProfile(userId, payload);
    }
    return ProfileModel.updateEmployerProfile(userId, payload);
  },

  getCandidateProfile(employerId, seekerId) {
    const db = getDb();
    const hasApplied = db
      .prepare(`
        SELECT 1 AS found
        FROM applications a
        JOIN jobs j ON j.job_id = a.job_id
        WHERE a.seeker_id = ? AND j.employer_id = ?
        LIMIT 1
      `)
      .get(seekerId, employerId);

    if (!hasApplied) {
      throw new ForbiddenError(
        'You can only access profiles of candidates who applied to your jobs'
      );
    }

    const user = UserModel.findById(seekerId);
    const profile = ProfileModel.getJobSeekerProfile(seekerId);
    if (!user || !profile) {
      throw new NotFoundError('Candidate profile not found');
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      ...profile,
    };
  },

  getApplicationResume(employerId, applicationId) {
    const application = ApplicationModel.findById(applicationId);
    if (!application) {
      throw new NotFoundError('Application not found');
    }
    if (application.employerId !== employerId) {
      throw new ForbiddenError('You can only access resumes for your own job postings');
    }

    const primaryUrl = application.resumeUrl || '';
    const fallbackUrl = application.applicant?.resumeUrl || '';
    const candidateUrls = [primaryUrl, fallbackUrl].filter(Boolean);

    if (candidateUrls.length === 0) {
      throw new NotFoundError('No resume provided for this application');
    }

    for (const url of candidateUrls) {
      if (url.startsWith('/api/v1/job-seeker/resume/file/')) {
        const filename = path.basename(url);
        const filePath = path.join(RESUME_UPLOAD_DIR, filename);
        if (fs.existsSync(filePath)) {
          return { type: 'file', filePath };
        }
      } else {
        return { type: 'url', resumeUrl: url };
      }
    }

    throw new NotFoundError('Resume file not found on disk');
  },
};

module.exports = employerService;
