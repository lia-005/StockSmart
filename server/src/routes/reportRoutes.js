
const express = require('express');
const { protect } = require('../middleware/auth');
const { getSalesReport } = require('../controllers/reportController');

const router = express.Router();

router.get('/sales', protect, getSalesReport);

module.exports = router;
