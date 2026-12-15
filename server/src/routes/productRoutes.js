const express = require('express');
const {
  createProduct,
  listProducts,
  getProduct,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect); // every product route requires a valid login token

router.route('/').post(createProduct).get(listProducts);
router.route('/:id').get(getProduct).put(updateProduct).delete(deleteProduct);

module.exports = router;
