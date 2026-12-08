const authService = require('../services/authService');
const asyncHandler = require('../utils/asyncHandler');

const authController = {
  register: asyncHandler(async (req, res) => {
    const data = await authService.register(req.body);
    res.status(201).json({
      success: true,
      data,
    });
  }),

  login: asyncHandler(async (req, res) => {
    const data = await authService.login(req.body);
    res.status(200).json({
      success: true,
      data,
    });
  }),

  me: asyncHandler(async (req, res) => {
    const data = authService.getMe(req.user);
    res.status(200).json({
      success: true,
      data,
    });
  }),

  updateProfile: asyncHandler(async (req, res) => {
    const data = authService.updateProfile(req.user, req.body);
    res.status(200).json({
      success: true,
      data,
    });
  }),

  logout: asyncHandler(async (req, res) => {
    authService.logout(req.user, req.auth);
    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  }),
};

module.exports = authController;
