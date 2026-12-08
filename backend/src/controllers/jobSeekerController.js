const path = require('node:path');
const jobSeekerService = require('../services/jobSeekerService');
const asyncHandler = require('../utils/asyncHandler');

const jobSeekerController = {
  getProfile: asyncHandler(async (req, res) => {
    const profile = jobSeekerService.getProfile(req.user.id);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),

  upsertProfile: asyncHandler(async (req, res) => {
    const profile = jobSeekerService.upsertProfile(req.user.id, req.body);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),

  uploadResume: asyncHandler(async (req, res) => {
    const profile = jobSeekerService.uploadResume(req.user.id, req.file);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),

  downloadOwnResume: asyncHandler(async (req, res) => {
    const filePath = jobSeekerService.getResumeFilePath(req.user.id, req.params.filename);
    const ext = path.extname(filePath);
    const disposition = req.query.download === 'true' ? 'attachment' : 'inline';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `${disposition}; filename="my-resume${ext}"`);
    res.sendFile(filePath);
  }),

  deleteResume: asyncHandler(async (req, res) => {
    const profile = jobSeekerService.deleteResume(req.user.id);
    res.status(200).json({
      success: true,
      data: profile,
    });
  }),
};

module.exports = jobSeekerController;
