const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');

router.get('/', authController.showLogin);
router.post('/login', authController.loginUser);

module.exports = router;