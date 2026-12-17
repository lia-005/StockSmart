const express = require('express');
const { protect } = require('../middleware/auth');
const {
  listInvoices,
  createInvoice,
  getInvoice,
  cancelInvoice,
} = require('../controllers/invoiceController');

const router = express.Router();

router.use(protect);
router.route('/').get(listInvoices).post(createInvoice);
router.get('/:id', getInvoice);
router.post('/:id/cancel', cancelInvoice);

module.exports = router;
