const express = require('express');
const router = express.Router();
const bikeController = require('../controllers/bike.controller');
const { authenticate, authorize } = require('../middleware/auth');
const deviceAuth = require('../middleware/deviceAuth');

// Public / Rider Routes
router.get('/', bikeController.getAllBikes);
router.get('/:id/location', authenticate, bikeController.getBikeLocation); // Rider app

// Device Endpoints (Protected with x-device-key)
router.get('/:id/lock-status', deviceAuth, bikeController.getLockStatus);
router.post('/:id/location', deviceAuth, bikeController.updateBikeLocation);

// Rider Rental Actions
router.post('/:id/unlock', authenticate, bikeController.unlockBike);

// Admin Routes
router.post('/', authenticate, authorize('admin'), bikeController.createBike);
router.patch('/:id/status', authenticate, authorize('admin'), bikeController.updateBikeStatus);

module.exports = router;