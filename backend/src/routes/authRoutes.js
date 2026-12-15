const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authMiddleware');
const { authRateLimiter, passwordResetRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

// Public Authentication Endpoints (protected against brute-force abuse via authRateLimiter)
router.post('/register', authRateLimiter, authController.register);
router.post('/login', authRateLimiter, authController.login);
router.post('/google', authRateLimiter, authController.googleAuth);

// Password Reset Endpoints (protected by separate passwordResetRateLimiter)
router.post('/forgot-password', passwordResetRateLimiter, authController.forgotPassword);
router.post('/reset-password', passwordResetRateLimiter, authController.resetPassword);

// Authenticated User Identity Endpoint
router.get('/me', authenticate, authController.getMe);
router.put('/profile', authenticate, authController.updateProfile);
router.put('/onboarding', authenticate, authController.updateOnboarding);

module.exports = router;

