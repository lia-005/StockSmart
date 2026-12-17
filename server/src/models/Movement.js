const mongoose = require('mongoose');
const { MOVEMENT_TYPES } = require('../utils/constants');

// All money fields are INTEGER PAISE.
const integer = {
  validator: Number.isInteger,
  message: '{PATH} must be a whole number',
};

const movementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', index: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },

    // Signed: stock-in positive, sale negative, adjustment either sign. Never zero.
    quantity: {
      type: Number,
      required: true,
      validate: [
        integer,
        { validator: (v) => v !== 0, message: 'quantity cannot be zero' },
      ],
    },

    // Cost per unit entered on stock-in (or on a positive adjustment when stock is zero).
    unitCostPaise: { type: Number, min: 0, validate: integer },

    // Sale snapshot. Stored at sale time so reports never recalculate from today's price/category.
    unitPrice: { type: Number, min: 0, validate: integer },
    gstRate: { type: Number, min: 0, max: 100, validate: integer },
    taxable: { type: Number, min: 0, validate: integer },
    gst: { type: Number, min: 0, validate: integer },
    cgst: { type: Number, min: 0, validate: integer },
    sgst: { type: Number, min: 0, validate: integer },
    igst: { type: Number, min: 0, validate: integer },
    costRemoved: { type: Number, min: 0, validate: integer },
    profit: { type: Number, validate: integer }, // can be negative if sold below cost

    note: { type: String, trim: true, maxlength: 300 },
  },
  { timestamps: true }
);

// Product page: "this owner's movements for this product, newest first".
movementSchema.index({ owner: 1, product: 1, createdAt: -1 });
// Sales report / dashboard: "this owner's sales in a date range".
movementSchema.index({ owner: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model('Movement', movementSchema);
