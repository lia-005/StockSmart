const mongoose = require('mongoose');

const integer = {
  validator: Number.isInteger,
  message: '{PATH} must be a whole number',
};

const invoiceItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1, validate: integer },
    unitPrice: { type: Number, required: true, min: 0, validate: integer },
    discount: { type: Number, default: 0, min: 0, validate: integer },
    gstRate: { type: Number, required: true, min: 0, validate: integer },
    taxable: { type: Number, required: true, min: 0, validate: integer },
    cgst: { type: Number, default: 0, min: 0, validate: integer },
    sgst: { type: Number, default: 0, min: 0, validate: integer },
    igst: { type: Number, default: 0, min: 0, validate: integer },
    gstAmount: { type: Number, required: true, min: 0, validate: integer },
    lineTotal: { type: Number, required: true, min: 0, validate: integer },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    idempotencyKey: { type: String, trim: true, maxlength: 200 },
    invoiceNumber: { type: String, required: true, trim: true },
    seller: {
      name: { type: String, trim: true, maxlength: 150, default: '' },
      shopName: { type: String, trim: true, maxlength: 150, default: '' },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
      address: { type: String, trim: true, maxlength: 300, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
      gstin: { type: String, trim: true, maxlength: 15, default: '' },
    },
    invoiceDate: { type: Date, required: true, default: Date.now },
    customer: {
      name: { type: String, required: true, trim: true, maxlength: 150 },
      phone: { type: String, trim: true, maxlength: 30, default: '' },
      address: { type: String, trim: true, maxlength: 300, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
      gstin: { type: String, trim: true, maxlength: 15, default: '' },
    },
    supplyType: { type: String, enum: ['intra', 'inter'], required: true },
    placeOfSupply: { type: String, trim: true, maxlength: 100, default: '' },
    items: { type: [invoiceItemSchema], validate: [(value) => value.length > 0, 'At least one item is required'] },
    subtotal: { type: Number, required: true, min: 0, validate: integer },
    discount: { type: Number, required: true, min: 0, validate: integer },
    taxableAmount: { type: Number, required: true, min: 0, validate: integer },
    cgstAmount: { type: Number, required: true, min: 0, validate: integer },
    sgstAmount: { type: Number, required: true, min: 0, validate: integer },
    igstAmount: { type: Number, required: true, min: 0, validate: integer },
    gstAmount: { type: Number, required: true, min: 0, validate: integer },
    grandTotal: { type: Number, required: true, min: 0, validate: integer },
    status: { type: String, enum: ['draft', 'issued', 'cancelled'], default: 'issued' },
    note: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

invoiceSchema.index({ owner: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ owner: 1, invoiceDate: -1 });
invoiceSchema.index(
  { owner: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

module.exports = mongoose.model('Invoice', invoiceSchema);
