const express = require('express');
const router = express.Router();
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const stationRoutes = require('./station.routes');
const reportRoutes = require('./report.routes');
const adminRoutes = require('./admin.routes'); // 1. استدعاء مسار الأدمن
const { authenticate, authorize } = require('../middleware/auth');

// Health Check Endpoint
router.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running smoothly' });
});

// Routes Mapping
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/stations', stationRoutes);
router.use('/reports', reportRoutes);
router.use('/admin', adminRoutes); // 2. ربط مسار الأدمن (/api/admin)

// Test Endpoints
router.get('/test-auth', authenticate, (req, res) => {
  res.json({ success: true, message: 'Authenticated successfully!', user: req.user });
});

router.get('/test-admin', authenticate, authorize('admin'), (req, res) => {
  res.json({ success: true, message: 'Welcome Admin! You have access to this resource.' });
});

module.exports = router;