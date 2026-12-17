import test from "node:test";
import assert from "node:assert/strict";
import { getDashboardDestination } from "../src/dashboardNavigation.js";

test("inventory statistic cards navigate to the products page without low-stock filtering", () => {
  for (const card of ["totalProducts", "unitsInStock", "stockValue"]) {
    assert.deepEqual(getDashboardDestination(card), {
      page: "Products",
      lowOnly: false
    });
  }
});

test("profit and recent sales statistics navigate to the sales report", () => {
  assert.deepEqual(getDashboardDestination("totalProfit"), {
    page: "Sales report"
  });
  assert.deepEqual(getDashboardDestination("unitsSoldLast7Days"), {
    page: "Sales report"
  });
});

test("low-stock statistics navigate to products with the filter enabled", () => {
  assert.deepEqual(getDashboardDestination("lowStockItems"), {
    page: "Products",
    lowOnly: true
  });
});

test("unknown dashboard card keys have no destination", () => {
  assert.equal(getDashboardDestination("unknown"), null);
});
