const mongoose = require('mongoose');

const invoiceCounterSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    year: { type: Number, required: true },
    sequence: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

invoiceCounterSchema.index({ owner: 1, year: 1 }, { unique: true });

module.exports = mongoose.model('InvoiceCounter', invoiceCounterSchema);
