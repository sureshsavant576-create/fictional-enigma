const fs = require('node:fs');
const path = require('node:path');
const ProfileModel = require('../models/ProfileModel');
const {
  RESUME_UPLOAD_DIR,
  validateResumeFileSignature,
} = require('../middleware/upload');
const { BadRequestError, NotFoundError } = require('../utils/errors');

function removeStoredFileIfLocal(resumeUrl) {
  if (!resumeUrl || !resumeUrl.startsWith('/api/v1/job-seeker/resume/file/')) {
    return;
  }
  const filename = path.basename(resumeUrl);
  const fullPath = path.join(RESUME_UPLOAD_DIR, filename);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

const jobSeekerService = {
  getProfile(userId) {
    const profile = ProfileModel.getJobSeekerProfile(userId);
    if (!profile) {
      throw new NotFoundError('Job seeker profile not found');
    }
    return profile;
  },

  upsertProfile(userId, payload) {
    const existing = ProfileModel.getJobSeekerProfile(userId);
    if (!existing) {
      return ProfileModel.createJobSeekerProfile(userId, payload);
    }
    return ProfileModel.updateJobSeekerProfile(userId, payload);
  },

  uploadResume(userId, file) {
    if (!file) {
      throw new BadRequestError('Resume file is required (field name: "resume")');
    }

    if (!validateResumeFileSignature(file.path, file.originalname)) {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
      throw new BadRequestError('Uploaded file content does not match a valid PDF, DOC, or DOCX document');
    }

    const existing = this.getProfile(userId);
    removeStoredFileIfLocal(existing.resumeUrl);

    const resumeUrl = `/api/v1/job-seeker/resume/file/${file.filename}`;
    return ProfileModel.updateJobSeekerProfile(userId, { resumeUrl });
  },

  getResumeFilePath(userId, requestedFilename) {
    const profile = this.getProfile(userId);
    if (!profile.resumeUrl) {
      throw new NotFoundError('No resume uploaded');
    }
    const storedFilename = path.basename(profile.resumeUrl);
    if (requestedFilename && requestedFilename !== storedFilename) {
      throw new NotFoundError('Resume file not found');
    }
    const fullPath = path.join(RESUME_UPLOAD_DIR, storedFilename);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundError('Resume file not found on disk');
    }
    return fullPath;
  },

  deleteResume(userId) {
    const profile = this.getProfile(userId);
    removeStoredFileIfLocal(profile.resumeUrl);
    return ProfileModel.updateJobSeekerProfile(userId, { resumeUrl: '' });
  },
};

module.exports = jobSeekerService;
