const JobModel = require('../models/JobModel');
const { ForbiddenError, NotFoundError } = require('../utils/errors');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');

const jobService = {
  listJobs(query) {
    const { page, limit, offset } = parsePagination(query);
    const { items, total } = JobModel.list({
      search: query.search || query.q,
      title: query.title,
      skills: query.skills,
      company: query.company,
      location: query.location,
      salary: query.salary,
      minSalary: query.minSalary,
      jobType: query.jobType,
      status: query.status,
      employerId: query.employerId ? Number(query.employerId) : undefined,
      sort: query.sort,
      limit,
      offset,
    });

    return {
      items,
      pagination: buildPaginationMeta(total, page, limit),
    };
  },

  getJobById(jobId) {
    const job = JobModel.findById(jobId);
    if (!job) {
      throw new NotFoundError('Job not found');
    }
    return job;
  },

  createJob(employerId, payload) {
    return JobModel.create({
      employerId,
      ...payload,
    });
  },

  updateJob(jobId, employerId, payload) {
    const existing = JobModel.findById(jobId);
    if (!existing) {
      throw new NotFoundError('Job not found');
    }
    if (existing.employerId !== employerId) {
      throw new ForbiddenError('You can only update your own job postings');
    }

    return JobModel.update(jobId, payload);
  },

  deleteJob(jobId, employerId) {
    const existing = JobModel.findById(jobId);
    if (!existing) {
      throw new NotFoundError('Job not found');
    }
    if (existing.employerId !== employerId) {
      throw new ForbiddenError('You can only delete your own job postings');
    }

    JobModel.delete(jobId);
  },
};

module.exports = jobService;
