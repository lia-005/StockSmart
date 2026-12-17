const destinations = {
  totalProducts: { page: "Products", lowOnly: false },
  unitsInStock: { page: "Products", lowOnly: false },
  stockValue: { page: "Products", lowOnly: false },
  totalProfit: { page: "Sales report" },
  lowStockItems: { page: "Products", lowOnly: true },
  unitsSoldLast7Days: { page: "Sales report" }
};

export function getDashboardDestination(card) {
  return destinations[card] || null;
}
