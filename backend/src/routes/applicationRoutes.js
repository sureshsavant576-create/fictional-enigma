const { Router } = require('express');
const { z } = require('zod');
const applicationController = require('../controllers/applicationController');
const { authenticate, requireRole } = require('../auth/middleware');
const validate = require('../utils/validate');
const UserModel = require('../models/UserModel');
const ApplicationModel = require('../models/ApplicationModel');

const router = Router();

const jobIdParamSchema = z.object({
  jobId: z.coerce.number().int().positive(),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const applySchema = z.object({
  resumeUrl: z.string().trim().max(500).optional().default(''),
  coverLetter: z
    .string()
    .trim()
    .min(1, 'Cover letter is required')
    .max(5000, 'Cover letter cannot exceed 5000 characters'),
});

const STATUS_ALIASES = {
  applied: 'applied',
  under_review: 'under_review',
  'under review': 'under_review',
  shortlisted: 'shortlisted',
  rejected: 'rejected',
  selected: 'selected',
};

const updateStatusSchema = z.object({
  applicationStatus: z
    .string()
    .transform((val) => STATUS_ALIASES[val.trim().toLowerCase()])
    .refine((val) => ApplicationModel.APPLICATION_STATUSES.includes(val), {
      message: `applicationStatus must be one of: ${ApplicationModel.APPLICATION_STATUSES.join(', ')}`,
    }),
});

// Job Seeker routes
router.post(
  '/jobs/:jobId',
  authenticate,
  requireRole(UserModel.ROLES.JOB_SEEKER),
  validate(jobIdParamSchema, 'params'),
  validate(applySchema),
  applicationController.apply
);

router.get(
  '/mine',
  authenticate,
  requireRole(UserModel.ROLES.JOB_SEEKER),
  applicationController.listMine
);

router.get(
  '/:id',
  authenticate,
  validate(idParamSchema, 'params'),
  applicationController.getById
);

router.delete(
  '/:id',
  authenticate,
  requireRole(UserModel.ROLES.JOB_SEEKER),
  validate(idParamSchema, 'params'),
  applicationController.withdraw
);

// Employer routes
router.get(
  '/jobs/:jobId',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(jobIdParamSchema, 'params'),
  applicationController.listByJob
);

router.patch(
  '/:id/status',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(idParamSchema, 'params'),
  validate(updateStatusSchema),
  applicationController.updateStatus
);

router.patch(
  '/:id/shortlist',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(idParamSchema, 'params'),
  applicationController.shortlist
);

module.exports = router;
