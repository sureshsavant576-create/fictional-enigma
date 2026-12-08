const { Router } = require('express');
const { z } = require('zod');
const jobController = require('../controllers/jobController');
const { authenticate, requireRole } = require('../auth/middleware');
const validate = require('../utils/validate');
const UserModel = require('../models/UserModel');
const JobModel = require('../models/JobModel');

const router = Router();

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const listJobsQuerySchema = z.object({
  search: z.string().optional(),
  q: z.string().optional(),
  title: z.string().optional(),
  skills: z.string().optional(),
  company: z.string().optional(),
  location: z.string().optional(),
  salary: z.string().optional(),
  minSalary: z.coerce.number().nonnegative().optional(),
  jobType: z.enum(JobModel.JOB_TYPES).optional(),
  status: z.enum(JobModel.JOB_STATUSES).optional(),
  employerId: z.coerce.number().int().positive().optional(),
  sort: z.enum(['latest', 'oldest']).optional().default('latest'),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

const createJobSchema = z.object({
  jobTitle: z.string().min(3, 'Job title must be at least 3 characters').max(150),
  description: z.string().min(10, 'Description must be at least 10 characters').max(10000),
  requiredSkills: z.array(z.string().min(1).max(50)).max(30).optional().default([]),
  location: z.string().min(2, 'Location is required').max(150),
  salaryRange: z.string().max(100).optional().default(''),
  jobType: z.enum(JobModel.JOB_TYPES),
});

const updateJobSchema = z
  .object({
    jobTitle: z.string().min(3).max(150).optional(),
    description: z.string().min(10).max(10000).optional(),
    requiredSkills: z.array(z.string().min(1).max(50)).max(30).optional(),
    location: z.string().min(2).max(150).optional(),
    salaryRange: z.string().max(100).optional(),
    jobType: z.enum(JobModel.JOB_TYPES).optional(),
    status: z.enum(JobModel.JOB_STATUSES).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

const updateJobStatusSchema = z.object({
  status: z
    .enum(['open', 'closed', 'active'])
    .transform((val) => (val === 'active' ? 'open' : val)),
});

// Public job browsing
router.get('/', validate(listJobsQuerySchema, 'query'), jobController.list);

// Employer's own jobs (must be registered before /:id)
router.get(
  '/employer/mine',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(listJobsQuerySchema, 'query'),
  jobController.listMine
);

router.get('/:id', validate(idParamSchema, 'params'), jobController.getById);

// Employer-only job management
router.post(
  '/',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(createJobSchema),
  jobController.create
);

router.patch(
  '/:id',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(idParamSchema, 'params'),
  validate(updateJobSchema),
  jobController.update
);

router.patch(
  '/:id/status',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(idParamSchema, 'params'),
  validate(updateJobStatusSchema),
  jobController.update
);

router.delete(
  '/:id',
  authenticate,
  requireRole(UserModel.ROLES.EMPLOYER),
  validate(idParamSchema, 'params'),
  jobController.remove
);

module.exports = router;
