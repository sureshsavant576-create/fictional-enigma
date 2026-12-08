const path = require('node:path');
const employerService = require('../services/employerService');
const jobService = require('../services/jobService');
const asyncHandler = require('../utils/asyncHandler');

const employerController = {
  getProfile: asyncHandler(async (req, res) => {
    const profile = employerService.getProfile(req.user.id);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),

  upsertProfile: asyncHandler(async (req, res) => {
    const profile = employerService.upsertProfile(req.user.id, req.body);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),

  listJobs: asyncHandler(async (req, res) => {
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

  getCandidateProfile: asyncHandler(async (req, res) => {
    const candidate = employerService.getCandidateProfile(
      req.user.id,
      Number(req.params.seekerId)
    );
    res.status(200).json({
      success: true,
      data: candidate,
    });
  }),

  getApplicationResume: asyncHandler(async (req, res) => {
    const result = employerService.getApplicationResume(
      req.user.id,
      Number(req.params.applicationId)
    );
    if (result.type === 'file') {
      const ext = path.extname(result.filePath);
      const disposition = req.query.download === 'true' ? 'attachment' : 'inline';
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `${disposition}; filename="candidate-resume${ext}"`);
      return res.sendFile(result.filePath);
    }
    return res.status(200).json({
      success: true,
      data: { resumeUrl: result.resumeUrl },
    });
  }),
};

module.exports = employerController;
