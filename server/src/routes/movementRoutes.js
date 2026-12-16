
const express = require('express');
const { protect } = require('../middleware/auth');

const {
  createMovement,
  getMovements,
} = require('../controllers/movementController');

const router = express.Router();

router.use(protect);

router.post('/products/:productId/movements', createMovement);
router.get('/movements', getMovements);

module.exports = router;
