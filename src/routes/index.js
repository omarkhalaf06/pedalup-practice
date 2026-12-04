const express = require('express');
const router = express.Router();
const authRoutes = require('./auth.routes');
const { authenticate, authorize } = require('../middleware/auth');

// Health Check Endpoint
router.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running smoothly' });
});

// Authentication Routes (/auth/register, /auth/login)
router.use('/auth', authRoutes);

// ==========================================
// Test Endpoints for Auth Middleware (Task 2)
// ==========================================

// 1. اختبار الـ Authenticate (يرجع 401 Unauthorized لو الطلب مفيوش token)
router.get('/test-auth', authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Authenticated successfully!',
    user: req.user
  });
});

// 2. اختبار الـ Authorize (يرجع 403 Forbidden لأن الحساب rider ومش admin)
router.get('/test-admin', authenticate, authorize('admin'), (req, res) => {
  res.json({
    success: true,
    message: 'Welcome Admin! You have access to this resource.'
  });
});

module.exports = router;