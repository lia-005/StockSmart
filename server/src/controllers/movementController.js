
const mongoose = require('mongoose');
const Product = require('../models/Product');
const Movement = require('../models/Movement');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { isValidObjectId } = require('../utils/productValidation');

const GST_RATES = {
  Electronics: 18,
  Stationery: 12,
  Accessories: 18,
  Other: 5,
};

const roundHalfUp = (value) => Math.floor(value + 0.5);

const rupeesToPaise = (value) =>
  Math.round((value + Number.EPSILON) * 100);

// POST /api/products/:productId/movements
const createMovement = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { type, quantity, note, unitCost } = req.body;

  if (!isValidObjectId(productId)) {
    throw new AppError('Invalid product ID', 400);
  }

  if (!['in', 'sale', 'adjustment'].includes(type)) {
    throw new AppError('Invalid movement type', 400);
  }

  if (!Number.isSafeInteger(quantity) || quantity === 0) {
    throw new AppError('Quantity must be a non-zero whole number', 400);
  }

  if (type !== 'adjustment' && quantity < 0) {
    throw new AppError('Quantity must be positive', 400);
  }

  if (note !== undefined && (typeof note !== 'string' || note.length > 300)) {
    throw new AppError('Note must be text with at most 300 characters', 400);
  }

  let unitCostPaise;

  if (unitCost !== undefined && unitCost !== '') {
    if (
      typeof unitCost !== 'number' ||
      !Number.isFinite(unitCost) ||
      unitCost < 0 ||
      unitCost > 100000000
    ) {
      throw new AppError('Unit cost must be a valid non-negative amount in rupees', 400);
    }

    unitCostPaise = rupeesToPaise(unitCost);
  }

  const session = await mongoose.startSession();
  let savedMovement;
  let updatedProduct;

  try {
    await session.withTransaction(async () => {
      const product = await Product.findOne({
        _id: productId,
        owner: req.user._id,
      }).session(session);

      if (!product) {
        throw new AppError('Product not found', 404);
      }

      const movementData = {
        product: product._id,
        owner: req.user._id,
        type,
        note: note?.trim() || undefined,
      };

      if (type === 'in') {
        if (!Number.isSafeInteger(unitCostPaise)) {
          throw new AppError('Unit cost is required for stock-in', 400);
        }

        const addedValue = quantity * unitCostPaise;

        if (!Number.isSafeInteger(addedValue)) {
          throw new AppError('Stock value is too large', 400);
        }

        product.quantity += quantity;
        product.stockValue += addedValue;

        movementData.quantity = quantity;
        movementData.unitCostPaise = unitCostPaise;
      }

      if (type === 'sale') {
        const soldQuantity = quantity;

        if (soldQuantity > product.quantity) {
          throw new AppError(
            `Insufficient stock. Available quantity: ${product.quantity}`,
            400
          );
        }

        if (product.sellingPrice * soldQuantity > Number.MAX_SAFE_INTEGER) {
          throw new AppError('Sale amount is too large', 400);
        }

        const costRemoved =
          soldQuantity === product.quantity
            ? product.stockValue
            : roundHalfUp(
                (product.stockValue * soldQuantity) / product.quantity
              );

        const grossAmount = product.sellingPrice * soldQuantity;
        const gstRate = GST_RATES[product.category];

        const taxable = roundHalfUp(
          (grossAmount * 100) / (100 + gstRate)
        );

        const gst = grossAmount - taxable;

        product.quantity -= soldQuantity;
        product.stockValue -= costRemoved;

        movementData.quantity = -soldQuantity;
        movementData.unitPrice = product.sellingPrice;
        movementData.gstRate = gstRate;
        movementData.taxable = taxable;
        movementData.gst = gst;
        movementData.costRemoved = costRemoved;
        movementData.profit = taxable - costRemoved;
      }

      if (type === 'adjustment') {
        const adjustmentQuantity = quantity;

        if (adjustmentQuantity > 0) {
          const cost =
            unitCostPaise !== undefined
              ? unitCostPaise
              : product.quantity > 0
                ? roundHalfUp(product.stockValue / product.quantity)
                : null;

          if (cost === null) {
            throw new AppError(
              'Unit cost is required when adding stock to an empty product',
              400
            );
          }

          const addedValue = adjustmentQuantity * cost;

          if (!Number.isSafeInteger(addedValue)) {
            throw new AppError('Stock value is too large', 400);
          }

          product.quantity += adjustmentQuantity;
          product.stockValue += addedValue;

          movementData.unitCostPaise = cost;
        } else {
          const removedQuantity = Math.abs(adjustmentQuantity);

          if (removedQuantity > product.quantity) {
            throw new AppError(
              `Insufficient stock. Available quantity: ${product.quantity}`,
              400
            );
          }

          const costRemoved =
            removedQuantity === product.quantity
              ? product.stockValue
              : roundHalfUp(
                  (product.stockValue * removedQuantity) / product.quantity
                );

          product.quantity -= removedQuantity;
          product.stockValue -= costRemoved;

          movementData.costRemoved = costRemoved;
        }

        movementData.quantity = adjustmentQuantity;
      }

      await product.save({ session });

      const created = await Movement.create([movementData], { session });
      savedMovement = created[0];
      updatedProduct = product;
    });
  } finally {
    await session.endSession();
  }

  res.status(201).json({
    success: true,
    message: 'Stock movement recorded successfully',
    movement: savedMovement,
    product: updatedProduct,
  });
});

// GET /api/movements
const getMovements = asyncHandler(async (req, res) => {
  const filter = { owner: req.user._id };
  if (req.query.productId) {
    if (!isValidObjectId(req.query.productId)) {
      throw new AppError('Invalid product id', 400);
    }
    filter.product = req.query.productId;
  }
  if (req.query.type) {
    if (!['in', 'sale', 'adjustment'].includes(req.query.type)) {
      throw new AppError('Invalid movement type', 400);
    }
    filter.type = req.query.type;
  }
  if (req.query.from || req.query.to) {
    filter.createdAt = {};
    if (req.query.from) {
      const from = new Date(req.query.from);
      if (Number.isNaN(from.getTime())) throw new AppError('Invalid from date', 400);
      filter.createdAt.$gte = from;
    }
    if (req.query.to) {
      const to = new Date(req.query.to);
      if (Number.isNaN(to.getTime())) throw new AppError('Invalid to date', 400);
      filter.createdAt.$lt = new Date(to.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  const movements = await Movement.find(filter)
    .populate('product', 'name sku category')
    .sort({ createdAt: -1 })
    .limit(200);

  res.json({
    success: true,
    count: movements.length,
    movements,
  });
});

module.exports = {
  createMovement,
  getMovements,
};
