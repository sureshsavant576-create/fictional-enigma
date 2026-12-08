const { Router } = require('express');
const { z } = require('zod');
const employerController = require('../controllers/employerController');
const { authenticate, requireRole } = require('../auth/middleware');
const validate = require('../utils/validate');
const UserModel = require('../models/UserModel');

const router = Router();

const seekerIdParamSchema = z.object({
  seekerId: z.coerce.number().int().positive(),
});

const applicationIdParamSchema = z.object({
  applicationId: z.coerce.number().int().positive(),
});

const profileSchema = z
  .object({
    companyName: z.string().min(1).max(150).optional(),
    companyDescription: z.string().max(3000).optional(),
    website: z.string().max(300).optional(),
    location: z.string().max(150).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one company profile field must be provided',
  });

router.use(authenticate, requireRole(UserModel.ROLES.EMPLOYER));

router.get('/profile', employerController.getProfile);
router.put('/profile', validate(profileSchema), employerController.upsertProfile);
router.patch('/profile', validate(profileSchema), employerController.upsertProfile);

router.get('/jobs', employerController.listJobs);

router.get(
  '/candidates/:seekerId',
  validate(seekerIdParamSchema, 'params'),
  employerController.getCandidateProfile
);

router.get(
  '/applications/:applicationId/resume',
  validate(applicationIdParamSchema, 'params'),
  employerController.getApplicationResume
);

module.exports = router;
