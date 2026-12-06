const express = require('express');
const router = express.Router();
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const stationRoutes = require('./station.routes');
const reportRoutes = require('./report.routes');
const adminRoutes = require('./admin.routes');
const bikeRoutes = require('./bike.routes');
const sessionRoutes = require('./session.routes');
const rentalRoutes = require('./rental.routes'); // 1. استدعاء مسار Rentals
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
router.use('/admin', adminRoutes);
router.use('/bikes', bikeRoutes);
router.use('/sessions', sessionRoutes);
router.use('/rentals', rentalRoutes); // 2. ربط مسار Rentals (/api/rentals)

module.exports = router;