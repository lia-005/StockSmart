
const Product = require('../models/Product');
const Movement = require('../models/Movement');
const asyncHandler = require('../utils/asyncHandler');

const getDashboardStats = asyncHandler(async (req, res) => {
  const owner = req.user._id;
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    productStats,
    totalProducts,
    lowStockCount,
    salesStats,
    recentSales,
  ] = await Promise.all([
    Product.aggregate([
      { $match: { owner } },
      {
        $group: {
          _id: null,
          totalUnits: { $sum: '$quantity' },
          stockValue: { $sum: '$stockValue' },
        },
      },
    ]),

    Product.countDocuments({ owner }),

    Product.countDocuments({
      owner,
      $expr: { $lt: ['$quantity', '$lowStockThreshold'] },
    }),

    Movement.aggregate([
      { $match: { owner, type: 'sale' } },
      {
        $lookup: {
          from: 'invoices',
          localField: 'invoice',
          foreignField: '_id',
          as: 'invoiceDetails',
        },
      },
      {
        $match: {
          $or: [
            { invoice: { $exists: false } },
            { invoice: null },
            { 'invoiceDetails.status': { $ne: 'cancelled' } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          totalProfit: { $sum: '$profit' },
        },
      },
    ]),

    Movement.aggregate([
      {
        $match: {
          owner,
          type: 'sale',
          createdAt: { $gte: sevenDaysAgo },
        },
      },
      {
        $lookup: {
          from: 'invoices',
          localField: 'invoice',
          foreignField: '_id',
          as: 'invoiceDetails',
        },
      },
      {
        $match: {
          $or: [
            { invoice: { $exists: false } },
            { invoice: null },
            { 'invoiceDetails.status': { $ne: 'cancelled' } },
          ],
        },
      },
      {
        $group: {
          _id: null,
          unitsSold: { $sum: { $abs: '$quantity' } },
        },
      },
    ]),
  ]);

  const products = productStats[0] || {};
  const sales = salesStats[0] || {};
  const recent = recentSales[0] || {};

  res.json({
    success: true,
    stats: {
      totalProducts,
      totalUnits: products.totalUnits || 0,
      stockValue: products.stockValue || 0,
      totalProfit: sales.totalProfit || 0,
      lowStockCount,
      unitsSoldLast7Days: recent.unitsSold || 0,
    },
  });
});

module.exports = { getDashboardStats };
