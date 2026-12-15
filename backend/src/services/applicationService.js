const ApplicationModel = require('../models/ApplicationModel');
const JobModel = require('../models/JobModel');
const ProfileModel = require('../models/ProfileModel');
const {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} = require('../utils/errors');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');

const applicationService = {
  applyToJob(jobId, seekerId, { resumeUrl, coverLetter }) {
    const job = JobModel.findById(jobId);
    if (!job) {
      throw new NotFoundError('Job not found');
    }
    if (job.status !== 'open') {
      throw new BadRequestError('This job is closed and no longer accepting applications');
    }

    const existing = ApplicationModel.findByJobAndSeeker(jobId, seekerId);
    if (existing) {
      throw new ConflictError('You have already applied to this job');
    }

    let resolvedResumeUrl = (resumeUrl || '').trim();
    if (!resolvedResumeUrl) {
      const profile = ProfileModel.getJobSeekerProfile(seekerId);
      resolvedResumeUrl = (profile?.resumeUrl || '').trim();
    }
    if (!resolvedResumeUrl) {
      throw new BadRequestError('Resume URL or an uploaded profile resume is required to apply');
    }

    return ApplicationModel.create({
      jobId,
      seekerId,
      resumeUrl: resolvedResumeUrl,
      coverLetter: (coverLetter || '').trim(),
    });
  },

  getApplicationById(applicationId, user) {
    const application = ApplicationModel.findById(applicationId);
    if (!application) {
      throw new NotFoundError('Application not found');
    }

    const isSeekerOwner = user.role === 'job_seeker' && application.seekerId === user.id;
    const isEmployerOwner = user.role === 'employer' && application.employerId === user.id;
    if (!isSeekerOwner && !isEmployerOwner) {
      throw new ForbiddenError('You do not have permission to view this application');
    }

    return application;
  },

  listMyApplications(seekerId, query) {
    const { page, limit, offset } = parsePagination(query);
    const { items, total } = ApplicationModel.listByJobSeeker(seekerId, { limit, offset });
    return {
      items,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  listJobApplicants(jobId, employerId, query) {
    const job = JobModel.findById(jobId);
    if (!job) {
      throw new NotFoundError('Job not found');
    }
    if (job.employerId !== employerId) {
      throw new ForbiddenError('You can only view applicants for your own job postings');
    }

    const { page, limit, offset } = parsePagination(query);
    const { items, total } = ApplicationModel.listByJob(jobId, { limit, offset });
    return {
      items,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  updateApplicationStatus(applicationId, employerId, applicationStatus) {
    const application = ApplicationModel.findById(applicationId);
    if (!application) {
      throw new NotFoundError('Application not found');
    }
    if (application.employerId !== employerId) {
      throw new ForbiddenError('You can only update applications for your own job postings');
    }

    return ApplicationModel.updateStatus(applicationId, applicationStatus);
  },

  withdrawApplication(applicationId, seekerId) {
    const application = ApplicationModel.findById(applicationId);
    if (!application) {
      throw new NotFoundError('Application not found');
    }
    if (application.seekerId !== seekerId) {
      throw new ForbiddenError('You can only withdraw your own applications');
    }

    ApplicationModel.delete(applicationId);
  },
};

module.exports = applicationService;
