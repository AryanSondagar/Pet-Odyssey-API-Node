const express = require('express');
const router = express.Router();
const {
  register,
  login,
  forgotPassword,
  resetPassword,
  refresh,
  logout,
  getCsrfToken,
} = require('./auth.controller');
const {
  loginRateLimit,
  refreshRateLimit,
  registerRateLimit,
  createRateLimiter,
} = require('../../common/middleware/rate-limit.middleware');
const { validateBody } = require('../../common/middleware/validate-body.middleware');
const { loginBody, registerBody, forgotPasswordBody, resetPasswordBody } = require('./auth.schema');

const forgotPasswordRateLimit = createRateLimiter(15 * 60 * 1000, 5, 'Too many reset requests. Try again later.');
const resetPasswordRateLimit = createRateLimiter(15 * 60 * 1000, 10, 'Too many reset attempts. Try again later.');

router.get('/csrf', getCsrfToken);
router.post('/register', registerRateLimit, validateBody(registerBody), register);
router.post('/login', loginRateLimit, validateBody(loginBody), login);
router.post('/forgot-password', forgotPasswordRateLimit, validateBody(forgotPasswordBody), forgotPassword);
router.post('/reset-password', resetPasswordRateLimit, validateBody(resetPasswordBody), resetPassword);
router.post('/refresh', refreshRateLimit, refresh);
router.post('/logout', logout);

module.exports = router;
