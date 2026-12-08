const jobService = require('../services/jobService');
const asyncHandler = require('../utils/asyncHandler');

const jobController = {
  list: asyncHandler(async (req, res) => {
    const result = jobService.listJobs(req.query);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  }),

  listMine: asyncHandler(async (req, res) => {
    const result = jobService.listJobs({
      ...req.query,
      employerId: req.user.id,
    });
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const job = jobService.getJobById(Number(req.params.id));
    res.status(200).json({
      success: true,
      data: job,
    });
  }),

  create: asyncHandler(async (req, res) => {
    const job = jobService.createJob(req.user.id, req.body);
    res.status(201).json({
      success: true,
      data: job,
    });
  }),

  update: asyncHandler(async (req, res) => {
    const job = jobService.updateJob(Number(req.params.id), req.user.id, req.body);
    res.status(200).json({
      success: true,
      data: job,
    });
  }),

  remove: asyncHandler(async (req, res) => {
    jobService.deleteJob(Number(req.params.id), req.user.id);
    res.status(200).json({
      success: true,
      message: 'Job deleted successfully',
    });
  }),
};

module.exports = jobController;
