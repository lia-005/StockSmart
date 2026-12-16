
const Movement = require('../models/Movement');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const getSalesReport = asyncHandler(async (req, res) => {
  const filter = {
    owner: req.user._id,
    type: 'sale',
  };

  // Optional daily filter: /api/reports/sales?date=2026-12-16
  if (req.query.date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(req.query.date)) {
      throw new AppError('Date must use YYYY-MM-DD format', 400);
    }

    const start = new Date(`${req.query.date}T00:00:00.000+05:30`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    if (Number.isNaN(start.getTime())) {
      throw new AppError('Invalid date', 400);
    }

    filter.createdAt = { $gte: start, $lt: end };
  }

  const movements = await Movement.find(filter)
    .populate('product', 'name sku')
    .sort({ createdAt: -1 });

  const sales = movements.map((movement) => ({
    _id: movement._id,
    date: movement.createdAt,
    product: movement.product,
    productName: movement.product?.name || 'Deleted product',
    quantity: Math.abs(movement.quantity),
    taxableAmount: movement.taxable || 0,
    gstAmount: movement.gst || 0,
    profit: movement.profit || 0,
  }));

  const totals = sales.reduce(
    (sum, sale) => ({
      totalSales: sum.totalSales + sale.taxableAmount + sale.gstAmount,
      taxableAmount: sum.taxableAmount + sale.taxableAmount,
      totalGST: sum.totalGST + sale.gstAmount,
      totalProfit: sum.totalProfit + sale.profit,
    }),
    {
      totalSales: 0,
      taxableAmount: 0,
      totalGST: 0,
      totalProfit: 0,
    }
  );

  res.json({
    success: true,
    report: {
      sales,
      totals,
    },
  });
});

module.exports = { getSalesReport };
