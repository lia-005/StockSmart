const mongoose = require('mongoose');
const { CATEGORIES } = require('../utils/constants');

// All money fields in this project are INTEGER PAISE (Rs 1,356.00 = 135600).
const integer = {
  validator: Number.isInteger,
  message: '{PATH} must be a whole number',
};

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Product name is required'], trim: true, maxlength: 150 },
    // SKU format/check-digit rules are enforced in Phase 2 (product module).
    sku: { type: String, required: [true, 'SKU is required'], trim: true, uppercase: true },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: { values: CATEGORIES, message: 'Category must be one of: ' + CATEGORIES.join(', ') },
    },
    sellingPrice: { type: Number, required: [true, 'Selling price is required'], min: 0, validate: integer },
    // quantity and stockValue are changed ONLY by the movement service (Phase 3).
    quantity: { type: Number, default: 0, min: 0, validate: integer },
    stockValue: { type: Number, default: 0, min: 0, validate: integer },
    lowStockThreshold: { type: Number, default: 5, min: 0, validate: integer },
    archived: { type: Boolean, default: false, index: true },
    archivedAt: { type: Date, default: null },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

// SKU is unique per owner, not globally.
productSchema.index({ owner: 1, sku: 1 }, { unique: true });
// Speeds up category filtering on the product list.
productSchema.index({ owner: 1, category: 1 });

module.exports = mongoose.model('Product', productSchema);
