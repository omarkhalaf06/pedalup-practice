const express = require('express');
const router = express.Router();
const userController = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth');

// جميع الـ endpoints هنا محمية بـ authenticate لازم Token صالح
router.get('/me', authenticate, userController.getProfile);
router.patch('/me', authenticate, userController.updateProfile);
router.get('/me/stats', authenticate, userController.getUserStats);

module.exports = router;