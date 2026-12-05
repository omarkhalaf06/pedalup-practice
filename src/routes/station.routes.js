const express = require('express');
const router = express.Router();
const stationController = require('../controllers/station.controller');
const { authenticate, authorize } = require('../middleware/auth');

// GET /api/stations - عرض كل المحطات
router.get('/', authenticate, stationController.getAllStations);

// POST /api/stations - إضافة محطة جديدة (Admin Only)
router.post('/', authenticate, authorize('admin'), stationController.createStation);

module.exports = router;