const express = require('express');
const router = express.Router();
const bikeController = require('../controllers/bike.controller');
const { authenticate, authorize } = require('../middleware/auth');

// GET /api/bikes - عرض العجل (مع إمكانية الـ Filters)
router.get('/', authenticate, bikeController.getAllBikes);

// POST /api/bikes - إضافة عجلة جديدة (Admin Only)
router.post('/', authenticate, authorize('admin'), bikeController.createBike);

// PATCH /api/bikes/:id/status - تعديل حالة عجلة (Admin Only)
router.patch('/:id/status', authenticate, authorize('admin'), bikeController.updateBikeStatus);

// POST /api/bikes/:id/unlock - فك قفل العجلة وبدء الرحلة (Rider)
router.post('/:id/unlock', authenticate, bikeController.unlockBike);

module.exports = router;