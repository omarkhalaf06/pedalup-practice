const express = require('express');
const router = express.Router();
const adminController = require('../controllers/admin.controller');
const { authenticate, authorize } = require('../middleware/auth');

// الأدمن فقط يقدر يعرض إحصائيات النظام
router.get('/stats', authenticate, authorize('admin'), adminController.getFleetStats);

module.exports = router;