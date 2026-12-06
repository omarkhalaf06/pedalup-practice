const express = require('express');
const router = express.Router();
const rentalController = require('../controllers/rental.controller');
const { authenticate } = require('../middleware/auth');

// GET /api/rentals/history - تاريخ الرحلات
router.get('/history', authenticate, rentalController.getRideHistory);

// POST /api/rentals/:id/end - إنهاء الرحلة
router.post('/:id/end', authenticate, rentalController.endRental);

module.exports = router;