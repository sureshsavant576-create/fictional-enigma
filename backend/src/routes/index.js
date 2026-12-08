const { Router } = require('express');
const authRoutes = require('./authRoutes');
const jobRoutes = require('./jobRoutes');
const applicationRoutes = require('./applicationRoutes');
const jobSeekerRoutes = require('./jobSeekerRoutes');
const employerRoutes = require('./employerRoutes');

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'onehash-api',
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/job-seeker', jobSeekerRoutes);
router.use('/employer', employerRoutes);
router.use('/jobs', jobRoutes);
router.use('/applications', applicationRoutes);

module.exports = router;
