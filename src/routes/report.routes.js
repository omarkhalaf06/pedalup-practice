const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');

// POST /api/reports - الراكب المسجل يبعت بلاغ
router.post('/', authenticate, reportController.createReport);

// GET /api/reports - الأدمن فقط يشوف البلاغات
router.get('/', authenticate, authorize('admin'), reportController.getAllReports);

module.exports = router;