const { Router } = require('express');
const { z } = require('zod');
const authController = require('../controllers/authController');
const { authenticate } = require('../auth/middleware');
const validate = require('../utils/validate');

const router = Router();

const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role: z.enum(['job_seeker', 'employer']),
  companyName: z.string().max(150).optional(),
  location: z.string().max(150).optional(),
});

const loginSchema = z.object({
  email: z.string().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z
  .object({
    // Job seeker fields
    skills: z.array(z.string().min(1).max(50)).max(30).optional(),
    education: z.string().max(500).optional(),
    experience: z.string().max(2000).optional(),
    resumeUrl: z.string().max(500).optional(),
    // Employer fields
    companyName: z.string().min(1).max(150).optional(),
    companyDescription: z.string().max(3000).optional(),
    website: z.string().max(300).optional(),
    location: z.string().max(150).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one profile field must be provided',
  });

router.post('/register', validate(registerSchema), authController.register);
router.post('/login', validate(loginSchema), authController.login);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.me);
router.patch('/profile', authenticate, validate(updateProfileSchema), authController.updateProfile);

module.exports = router;
