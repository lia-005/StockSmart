const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const InvoiceCounter = require('../models/InvoiceCounter');
const Product = require('../models/Product');
const Movement = require('../models/Movement');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { roundHalfUp, calculateGst } = require('../utils/gst');

const GST_RATES = {
  Electronics: 18,
  Stationery: 12,
  Accessories: 18,
  Other: 5,
};


const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isObjectId = (value) =>
  typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value);

function validateCustomer(customer) {
  if (!isPlainObject(customer)) return 'Customer details are required';
  if (typeof customer.name !== 'string' || !customer.name.trim()) {
    return 'Customer name is required';
  }
  if (customer.name.trim().length > 150) return 'Customer name must be at most 150 characters';
  if (customer.phone !== undefined && customer.phone !== '') {
    if (typeof customer.phone !== 'string' || !/^[6-9]\d{9}$/.test(customer.phone.trim())) {
      return 'Customer phone must be a valid 10-digit Indian mobile number';
    }
  }
  if (customer.gstin !== undefined && customer.gstin !== '') {
    if (typeof customer.gstin !== 'string' ||
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(customer.gstin.trim().toUpperCase())) {
      return 'Customer GSTIN must use a valid Indian GSTIN format';
    }
  }
  if (customer.state !== undefined && customer.state !== '' &&
    (typeof customer.state !== 'string' || customer.state.trim().length > 100)) {
    return 'Customer state must be text with at most 100 characters';
  }
  return null;
}

async function allocateInvoiceNumber(ownerId, session) {
  const year = new Date().getUTCFullYear();
  const counter = await InvoiceCounter.findOneAndUpdate(
    { owner: ownerId, year },
    { $inc: { sequence: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );
  return `SS-${year}-${String(counter.sequence).padStart(6, '0')}`;
}

// POST /api/invoices
const createInvoice = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const customerError = validateCustomer(body.customer);
  if (customerError) throw new AppError(customerError, 400);

  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new AppError('At least one invoice item is required', 400);
  }
  if (!['intra', 'inter'].includes(body.supplyType)) {
    throw new AppError('Supply type must be intra or inter', 400);
  }
  const idempotencyKey =
    (typeof req.get('Idempotency-Key') === 'string' && req.get('Idempotency-Key').trim()) ||
    (typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()) ||
    null;
  if (idempotencyKey && idempotencyKey.length > 200) {
    throw new AppError('Idempotency key must be at most 200 characters', 400);
  }

  const session = await mongoose.startSession();
  let invoice;
  let replayed = false;

  try {
    await session.withTransaction(async () => {
      if (idempotencyKey) {
        const existing = await Invoice.findOne({
          owner: req.user._id,
          idempotencyKey,
        }).session(session);
        if (existing) {
          invoice = existing;
          replayed = true;
          return;
        }
      }
      const invoiceItems = [];
      const movementItems = [];

      for (const item of body.items) {
        if (!isPlainObject(item) || !isObjectId(item.productId)) {
          throw new AppError('Each invoice item must contain a valid productId', 400);
        }
        if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
          throw new AppError('Invoice item quantity must be a positive whole number', 400);
        }

        const discount =
          item.discount === undefined || item.discount === ''
            ? 0
            : item.discount;
        if (
          typeof discount !== 'number' ||
          !Number.isSafeInteger(discount) ||
          discount < 0
        ) {
          throw new AppError('Invoice item discount must be whole paise', 400);
        }

        const product = await Product.findOne({
          _id: item.productId,
          owner: req.user._id,
          archived: { $ne: true },
        }).session(session);
        if (!product) throw new AppError('Product not found', 404);
        if (item.quantity > product.quantity) {
          throw new AppError(
            `Insufficient stock for ${product.name}. Available quantity: ${product.quantity}`,
            400
          );
        }

        const unitPrice =
          item.unitPrice === undefined || item.unitPrice === ''
            ? product.sellingPrice
            : item.unitPrice;
        if (
          typeof unitPrice !== 'number' ||
          !Number.isSafeInteger(unitPrice) ||
          unitPrice < 0 ||
          unitPrice > 10_000_000_000
        ) {
          throw new AppError('Invoice item unit price must be whole paise', 400);
        }

        const gross = item.quantity * unitPrice;
        if (!Number.isSafeInteger(gross)) {
          throw new AppError('Invoice amount is too large', 400);
        }
        if (discount > gross) {
          throw new AppError(`Discount exceeds the line total for ${product.name}`, 400);
        }

        const taxable = gross - discount;
        const gstRate =
          item.gstRate === undefined ? GST_RATES[product.category] : item.gstRate;
        if (!Number.isSafeInteger(gstRate) || gstRate < 0 || gstRate > 100) {
          throw new AppError('GST rate must be a whole percentage from 0 to 100', 400);
        }
        const gst = calculateGst(taxable, gstRate, body.supplyType);

        const costRemoved =
          item.quantity === product.quantity
            ? product.stockValue
            : roundHalfUp((product.stockValue * item.quantity) / product.quantity);

        product.quantity -= item.quantity;
        product.stockValue -= costRemoved;
        await product.save({ session });

        invoiceItems.push({
          product: product._id,
          name: product.name,
          sku: product.sku,
          quantity: item.quantity,
          unitPrice,
          discount,
          gstRate,
          taxable,
          cgst: gst.cgst,
          sgst: gst.sgst,
          igst: gst.igst,
          gstAmount: gst.gstAmount,
          lineTotal: taxable + gst.gstAmount,
        });
        movementItems.push({
          product,
          quantity: item.quantity,
          unitPrice,
          gstRate,
          taxable,
          cgst: gst.cgst,
          sgst: gst.sgst,
          igst: gst.igst,
          gst: gst.gstAmount,
          costRemoved,
          profit: taxable - costRemoved,
        });
      }

      const subtotal = invoiceItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      );
      const discount = invoiceItems.reduce((sum, item) => sum + item.discount, 0);
      const taxableAmount = invoiceItems.reduce((sum, item) => sum + item.taxable, 0);
      const cgstAmount = invoiceItems.reduce((sum, item) => sum + item.cgst, 0);
      const sgstAmount = invoiceItems.reduce((sum, item) => sum + item.sgst, 0);
      const igstAmount = invoiceItems.reduce((sum, item) => sum + item.igst, 0);
      const gstAmount = cgstAmount + sgstAmount + igstAmount;
      const grandTotal = taxableAmount + gstAmount;

      const invoiceNumber = await allocateInvoiceNumber(req.user._id, session);
      const [savedInvoice] = await Invoice.create(
        [
          {
            owner: req.user._id,
            idempotencyKey: idempotencyKey || undefined,
            invoiceNumber,
            seller: {
              name: typeof req.user.name === 'string' ? req.user.name.trim() : '',
              shopName: typeof req.user.shopName === 'string' ? req.user.shopName.trim() : '',
              address: '',
              state: '',
              gstin: '',
              phone: '',
            },
            customer: {
              name: body.customer.name.trim(),
              phone: typeof body.customer.phone === 'string' ? body.customer.phone.trim() : '',
              address: typeof body.customer.address === 'string' ? body.customer.address.trim() : '',
              state: typeof body.customer.state === 'string' ? body.customer.state.trim() : '',
              gstin: typeof body.customer.gstin === 'string' ? body.customer.gstin.trim().toUpperCase() : '',
            },
            supplyType: body.supplyType,
            placeOfSupply:
              typeof body.placeOfSupply === 'string'
                ? body.placeOfSupply.trim()
                : '',
            items: invoiceItems,
            subtotal,
            discount,
            taxableAmount,
            cgstAmount,
            sgstAmount,
            igstAmount,
            gstAmount,
            grandTotal,
            note: typeof body.note === 'string' ? body.note.trim() : '',
          },
        ],
        { session }
      );

      await Movement.create(
        movementItems.map((movement) => ({
          product: movement.product._id,
          owner: req.user._id,
          invoice: savedInvoice._id,
          type: 'sale',
          quantity: -movement.quantity,
          unitPrice: movement.unitPrice,
          gstRate: movement.gstRate,
          taxable: movement.taxable,
          gst: movement.gst,
          cgst: movement.cgst,
          sgst: movement.sgst,
          igst: movement.igst,
          costRemoved: movement.costRemoved,
          profit: movement.profit,
          note: `Invoice ${savedInvoice.invoiceNumber}`,
        })),
        { session, ordered: true }
      );

      invoice = savedInvoice;
    });
  } finally {
    await session.endSession();
  }

  res.status(replayed ? 200 : 201).json({
    success: true,
    invoice,
  });
});

// GET /api/invoices
const listInvoices = asyncHandler(async (req, res) => {
  const invoices = await Invoice.find({ owner: req.user._id })
    .sort({ invoiceDate: -1, createdAt: -1 })
    .limit(500);
  res.json({ success: true, count: invoices.length, invoices });
});

// GET /api/invoices/:id
const getInvoice = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) {
    throw new AppError('Invalid invoice id', 400);
  }
  const invoice = await Invoice.findOne({
    _id: req.params.id,
    owner: req.user._id,
  });
  if (!invoice) throw new AppError('Invoice not found', 404);
  res.json({ success: true, invoice });
});

// POST /api/invoices/:id/cancel
const cancelInvoice = asyncHandler(async (req, res) => {
  if (!isObjectId(req.params.id)) {
    throw new AppError('Invalid invoice id', 400);
  }

  const session = await mongoose.startSession();
  let invoice;
  try {
    await session.withTransaction(async () => {
      invoice = await Invoice.findOne({
        _id: req.params.id,
        owner: req.user._id,
      }).session(session);
      if (!invoice) throw new AppError('Invoice not found', 404);
      if (invoice.status === 'cancelled') {
        throw new AppError('Invoice is already cancelled', 400);
      }

      const movements = await Movement.find({
        owner: req.user._id,
        invoice: invoice._id,
        type: 'sale',
      }).session(session);

      for (const sale of movements) {
        const product = await Product.findOne({
          _id: sale.product,
          owner: req.user._id,
        }).session(session);
        if (!product) continue;
        if (product.archived) continue;
        product.quantity += Math.abs(sale.quantity);
        product.stockValue += sale.costRemoved || 0;
        await product.save({ session });
        await Movement.create(
          [
            {
              product: product._id,
              owner: req.user._id,
              invoice: invoice._id,
              type: 'adjustment',
              quantity: Math.abs(sale.quantity),
              costRemoved: 0,
              unitCostPaise: sale.costRemoved
                ? Math.round(sale.costRemoved / Math.abs(sale.quantity))
                : 0,
              note: `Reversal for cancelled invoice ${invoice.invoiceNumber}`,
            },
          ],
          { session }
        );
      }

      invoice.status = 'cancelled';
      await invoice.save({ session });
    });
  } finally {
    await session.endSession();
  }

  res.json({ success: true, message: 'Invoice cancelled and stock restored', invoice });
});

module.exports = {
  listInvoices,
  createInvoice,
  getInvoice,
  cancelInvoice,
};
