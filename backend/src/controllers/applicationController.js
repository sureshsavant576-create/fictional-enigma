const applicationService = require('../services/applicationService');
const asyncHandler = require('../utils/asyncHandler');

const applicationController = {
  apply: asyncHandler(async (req, res) => {
    const application = applicationService.applyToJob(
      Number(req.params.jobId),
      req.user.id,
      req.body
    );
    res.status(201).json({
      success: true,
      data: application,
    });
  }),

  listMine: asyncHandler(async (req, res) => {
    const result = applicationService.listMyApplications(req.user.id, req.query);
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  }),

  getById: asyncHandler(async (req, res) => {
    const application = applicationService.getApplicationById(
      Number(req.params.id),
      req.user
    );
    res.status(200).json({
      success: true,
      data: application,
    });
  }),

  listByJob: asyncHandler(async (req, res) => {
    const result = applicationService.listJobApplicants(
      Number(req.params.jobId),
      req.user.id,
      req.query
    );
    res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const application = applicationService.updateApplicationStatus(
      Number(req.params.id),
      req.user.id,
      req.body.applicationStatus
    );
    res.status(200).json({
      success: true,
      data: application,
    });
  }),

  shortlist: asyncHandler(async (req, res) => {
    const application = applicationService.updateApplicationStatus(
      Number(req.params.id),
      req.user.id,
      'shortlisted'
    );
    res.status(200).json({
      success: true,
      data: application,
    });
  }),

  withdraw: asyncHandler(async (req, res) => {
    applicationService.withdrawApplication(Number(req.params.id), req.user.id);
    res.status(200).json({
      success: true,
      data: { message: 'Application withdrawn' },
    });
  }),
};

module.exports = applicationController;
