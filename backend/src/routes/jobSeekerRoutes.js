const { Router } = require('express');
const { z } = require('zod');
const jobSeekerController = require('../controllers/jobSeekerController');
const { authenticate, requireRole } = require('../auth/middleware');
const { handleResumeUpload } = require('../middleware/upload');
const validate = require('../utils/validate');
const UserModel = require('../models/UserModel');

const router = Router();

const profileSchema = z
  .object({
    skills: z.array(z.string().min(1).max(50)).max(30).optional(),
    education: z.string().max(500).optional(),
    experience: z.string().max(2000).optional(),
    resumeUrl: z.string().max(500).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

router.use(authenticate, requireRole(UserModel.ROLES.JOB_SEEKER));

router.get('/profile', jobSeekerController.getProfile);
router.put('/profile', validate(profileSchema), jobSeekerController.upsertProfile);
router.patch('/profile', validate(profileSchema), jobSeekerController.upsertProfile);

router.post('/resume', handleResumeUpload, jobSeekerController.uploadResume);
router.get('/resume', jobSeekerController.downloadOwnResume);
router.get('/resume/file/:filename', jobSeekerController.downloadOwnResume);
router.delete('/resume', jobSeekerController.deleteResume);

module.exports = router;
