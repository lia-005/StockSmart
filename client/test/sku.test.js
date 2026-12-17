import test from "node:test";
import assert from "node:assert/strict";
import { completeSkuCheckDigit, computeCheckDigit } from "../src/sku.js";

test("generates a check digit from a category prefix and four-digit code", () => {
  assert.equal(completeSkuCheckDigit("ACC-0001", "Accessories"), "ACC-0001-8");
  assert.equal(completeSkuCheckDigit("STA-1907", "Stationery"), "STA-1907-2");
});

test("recalculates a full SKU when its category or code changes", () => {
  assert.equal(completeSkuCheckDigit("ACC-0001-0", "Accessories"), "ACC-0001-8");
  assert.equal(completeSkuCheckDigit("ELE-0001-9", "Stationery"), "ELE-0001-3");
  assert.equal(completeSkuCheckDigit("ACC-0008-3", "Accessories"), "ACC-0008-3");
});

test("leaves incomplete and malformed SKU input unchanged", () => {
  assert.equal(completeSkuCheckDigit("ACC-", "Accessories"), "ACC-");
  assert.equal(completeSkuCheckDigit("ACC-00A1", "Accessories"), "ACC-00A1");
});

test("uses X for a check value of ten", () => {
  assert.equal(computeCheckDigit("0016", 1), "X");
  assert.equal(completeSkuCheckDigit("ELE-0016", "Electronics"), "ELE-0016-X");
});
