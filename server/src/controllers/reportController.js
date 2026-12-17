
const Movement = require('../models/Movement');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const isValidDateKey = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
};
const istStart = (value) => new Date(`${value}T00:00:00.000+05:30`);
const istTodayKey = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};
const addIstDays = (dateKey, days) => {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
};

const getSalesReport = asyncHandler(async (req, res) => {
  const filter = {
    owner: req.user._id,
    type: 'sale',
  };

  let period = null;
  if (req.query.date) {
    if (!isValidDateKey(req.query.date)) throw new AppError('Invalid date', 400);
    const start = istStart(req.query.date);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    filter.createdAt = { $gte: start, $lt: end };
    period = { mode: 'date', from: req.query.date, to: req.query.date };
  } else if (req.query.all !== 'true') {
    const to = req.query.to ? req.query.to : istTodayKey();
    const from = req.query.from ? req.query.from : addIstDays(to, -6);
    if (!isValidDateKey(from) || !isValidDateKey(to)) {
      throw new AppError('Invalid date range', 400);
    }
    if (from > to) throw new AppError('From date must not be after to date', 400);
    filter.createdAt = {
      $gte: istStart(from),
      $lt: new Date(istStart(to).getTime() + 24 * 60 * 60 * 1000),
    };
    period = { mode: 'range', from, to };
  }
  if (req.query.all === 'true') period = { mode: 'all', from: null, to: null };

  const movements = await Movement.find(filter)
    .populate('product', 'name sku')
    .populate({
      path: 'invoice',
      match: { owner: req.user._id },
      select: 'invoiceNumber items supplyType status',
    })
    .sort({ createdAt: -1 });

  const sales = movements.filter(
    (movement) => movement.invoice?.status !== 'cancelled'
  ).map((movement) => {
    const quantity = Math.abs(movement.quantity);
    const invoiceItem = movement.invoice?.items?.find(
      (item) =>
        String(item.product) === String(movement.product?._id) &&
        item.quantity === quantity &&
        item.unitPrice === movement.unitPrice &&
        item.taxable === movement.taxable
    );
    const cgst = movement.cgst ?? invoiceItem?.cgst ?? null;
    const sgst = movement.sgst ?? invoiceItem?.sgst ?? null;
    const igst = movement.igst ?? invoiceItem?.igst ?? null;
    const taxableAmount = movement.taxable || 0;
    const gstAmount = movement.gst || 0;

    return {
      _id: movement._id,
      date: movement.createdAt,
      product: movement.product,
      productName: movement.product?.name || 'Deleted product',
      quantity,
      unitPrice: movement.unitPrice ?? 0,
      priceIncludesTax: false,
      taxableAmount,
      gstAmount,
      gstRate: movement.gstRate ?? invoiceItem?.gstRate ?? null,
      cgst,
      sgst,
      igst,
      taxBreakdownAvailable: cgst !== null && sgst !== null && igst !== null,
      costOfGoodsSold: movement.costRemoved || 0,
      profit: movement.profit || 0,
      invoiceNumber: movement.invoice?.invoiceNumber || null,
      supplyType: movement.invoice?.supplyType || null,
    };
  });

  const totals = sales.reduce(
    (sum, sale) => ({
      totalSales: sum.totalSales + sale.taxableAmount + sale.gstAmount,
        taxableAmount: sum.taxableAmount + sale.taxableAmount,
        totalGST: sum.totalGST + sale.gstAmount,
        cgstAmount: sum.cgstAmount + (sale.cgst || 0),
        sgstAmount: sum.sgstAmount + (sale.sgst || 0),
        igstAmount: sum.igstAmount + (sale.igst || 0),
        unitsSold: sum.unitsSold + sale.quantity,
      totalProfit: sum.totalProfit + sale.profit,
    }),
    {
      totalSales: 0,
      taxableAmount: 0,
      totalGST: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      unitsSold: 0,
      totalProfit: 0,
    }
  );

  res.json({
    success: true,
    report: {
      sales,
      totals,
      period,
    },
  });
});

module.exports = { getSalesReport };
