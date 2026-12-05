const express = require('express');
const router = express.Router();
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const { authenticate, authorize } = require('../middleware/auth');

// Health Check Endpoint
router.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running smoothly' });
});

// Authentication Routes (/auth/register, /auth/login)
router.use('/auth', authRoutes);

// User Profile & Stats Routes (/users/me, /users/me/stats)
router.use('/users', userRoutes);

// ==========================================
// Test Endpoints for Auth Middleware (Task 2)
// ==========================================

router.get('/test-auth', authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Authenticated successfully!',
    user: req.user
  });
});

router.get('/test-admin', authenticate, authorize('admin'), (req, res) => {
  res.json({
    success: true,
    message: 'Welcome Admin! You have access to this resource.'
  });
});

module.exports = router;