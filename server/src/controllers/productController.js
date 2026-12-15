const mongoose = require('mongoose');
const Product = require('../models/Product');
const Movement = require('../models/Movement');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { CATEGORIES } = require('../utils/constants');
const { validateProductInput, isValidObjectId } = require('../utils/productValidation');

// Turns user text into a literal search string (so "." or "(" cannot act as regex code).
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const failIfErrors = (errors) => {
  if (Object.keys(errors).length > 0) throw new AppError('Validation failed', 400, errors);
};

// Finds a product only if it belongs to the logged-in owner.
// "Not yours" and "does not exist" look identical on purpose: both are 404.
async function findOwnedProduct(id, ownerId) {
  if (!isValidObjectId(id)) {
    throw new AppError('Invalid product id', 400, { id: 'Must be a 24-character hexadecimal id' });
  }
  const product = await Product.findOne({ _id: id, owner: ownerId });
  if (!product) throw new AppError('Product not found', 404);
  return product;
}

// POST /api/products
const createProduct = asyncHandler(async (req, res) => {
  const { data, errors } = validateProductInput(req.body, { partial: false });
  failIfErrors(errors);

  // owner comes from the verified token; quantity and stockValue start at 0 (model defaults).
  const product = await Product.create({ ...data, owner: req.user._id });
  res.status(201).json({ success: true, product });
});

// GET /api/products?search=&category=&lowStock=true
const listProducts = asyncHandler(async (req, res) => {
  const { search, category, lowStock } = req.query;
  const errors = {};
  const filter = { owner: req.user._id }; // always scoped to the logged-in owner

  // Empty values (e.g. an "All" dropdown sending category=) simply mean "no filter".
  if (search !== undefined && search !== '') {
    if (typeof search !== 'string') errors.search = 'search must be text';
    else if (search.trim().length > 100) errors.search = 'search must be at most 100 characters';
    else if (search.trim() !== '') {
      const matcher = { $regex: escapeRegex(search.trim()), $options: 'i' };
      filter.$or = [{ name: matcher }, { sku: matcher }];
    }
  }

  if (category !== undefined && category !== '') {
    if (typeof category !== 'string' || !CATEGORIES.includes(category)) {
      errors.category = `category must be one of: ${CATEGORIES.join(', ')}`;
    } else filter.category = category;
  }

  if (lowStock !== undefined && lowStock !== '') {
    if (lowStock === 'true') {
      // Strictly less than: quantity equal to the threshold is NOT low stock.
      filter.$expr = { $lt: ['$quantity', '$lowStockThreshold'] };
    } else if (lowStock !== 'false') {
      errors.lowStock = "lowStock must be 'true' or 'false'";
    }
  }

  failIfErrors(errors);

  const products = await Product.find(filter)
    .sort({ name: 1, _id: 1 })
    .collation({ locale: 'en', strength: 2 }); // case-insensitive A-Z ordering

  res.json({ success: true, count: products.length, products });
});

// GET /api/products/:id
const getProduct = asyncHandler(async (req, res) => {
  const product = await findOwnedProduct(req.params.id, req.user._id);
  res.json({ success: true, product });
});

// PUT /api/products/:id   (only the fields you send are changed)
const updateProduct = asyncHandler(async (req, res) => {
  const product = await findOwnedProduct(req.params.id, req.user._id);

  const { data, errors } = validateProductInput(req.body, { partial: true, existing: product });
  failIfErrors(errors);
  if (Object.keys(data).length === 0) {
    throw new AppError('Provide at least one field to update', 400);
  }

  // save() writes only the changed paths, so quantity/stockValue are never touched here.
  product.set(data);
  await product.save();
  res.json({ success: true, product });
});

// DELETE /api/products/:id   (also deletes the product's movements, all-or-nothing)
const deleteProduct = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new AppError('Invalid product id', 400, { id: 'Must be a 24-character hexadecimal id' });
  }

  const session = await mongoose.startSession();
  let deletedMovements = null; // stays null if the product was not found
  try {
    await session.withTransaction(async () => {
      deletedMovements = null; // withTransaction may re-run this function after a transient error
      const product = await Product.findOneAndDelete({ _id: id, owner: req.user._id }, { session });
      if (!product) return;
      const result = await Movement.deleteMany({ product: product._id, owner: req.user._id }, { session });
      deletedMovements = result.deletedCount;
    });
  } finally {
    await session.endSession();
  }

  if (deletedMovements === null) throw new AppError('Product not found', 404);
  res.json({ success: true, message: 'Product deleted', deletedMovements });
});

module.exports = { createProduct, listProducts, getProduct, updateProduct, deleteProduct };
