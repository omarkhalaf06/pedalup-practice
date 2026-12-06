const express = require('express');
const router = express.Router();
const sessionController = require('../controllers/session.controller');
const { authenticate } = require('../middleware/auth');

router.post('/start', authenticate, sessionController.startSession);
router.post('/end', authenticate, sessionController.endSession);
router.get('/active', authenticate, sessionController.getActiveSession);
router.get('/history', authenticate, sessionController.getRideHistory);

module.exports = router;