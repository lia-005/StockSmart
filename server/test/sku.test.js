// Pure logic tests: no database or server needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateSku, computeCheckDigit, normalizeSku } = require('../src/utils/sku');

test('valid SKUs from the SRS are accepted', () => {
  assert.equal(validateSku('ELE-0042-3', 'Electronics'), null);
  assert.equal(validateSku('STA-1907-2', 'Stationery'), null);
  assert.equal(validateSku('ACC-0008-3', 'Accessories'), null);
  assert.equal(validateSku('ELE-0016-X', 'Electronics'), null); // sum 32 -> 32 mod 11 = 10 -> X
});

test('hand-calculated SKUs for every category are accepted', () => {
  assert.equal(validateSku('ELE-0001-9', 'Electronics'), null); // 4+5=9
  assert.equal(validateSku('STA-0001-3', 'Stationery'), null); // 4+10=14 -> 3
  assert.equal(validateSku('ACC-0001-8', 'Accessories'), null); // 4+15=19 -> 8
  assert.equal(validateSku('OTH-0001-2', 'Other'), null); // 4+20=24 -> 2
  assert.equal(validateSku('OTH-0100-0', 'Other'), null); // 2+20=22 -> 0
});

test('wrong check digit is rejected and the expected digit is reported', () => {
  const msg = validateSku('ELE-0042-4', 'Electronics');
  assert.match(msg, /check digit/i);
  assert.match(msg, /"3"/);
});

test('prefix that does not match the category is rejected', () => {
  assert.match(validateSku('STA-0042-3', 'Electronics'), /does not match category/);
  assert.match(validateSku('ELE-0042-3', 'Stationery'), /does not match category/);
});

test('STA-0042-3 is also invalid on its own (check digit should be 8)', () => {
  assert.match(validateSku('STA-0042-3', 'Stationery'), /check digit/i);
});

test('bad formats are rejected', () => {
  ['ELE0042-3', 'ELE-042-3', 'ELE-00421-3', 'EL-0042-3', 'ELE-0042-Y', 'ELE-0042-', '', ' ', 'ELE-00A2-3'].forEach((bad) => {
    assert.match(validateSku(bad, 'Electronics'), /must look like/, `should reject "${bad}"`);
  });
});

test('unknown category cannot be checked', () => {
  assert.match(validateSku('ELE-0042-3', 'Toys'), /Category/);
});

test('input is trimmed and upper-cased before checking', () => {
  assert.equal(normalizeSku('  ele-0016-x '), 'ELE-0016-X');
  assert.equal(validateSku('  ele-0016-x ', 'Electronics'), null);
});

test('computeCheckDigit matches the formula', () => {
  assert.equal(computeCheckDigit('0042', 1), '3');
  assert.equal(computeCheckDigit('1907', 2), '2');
  assert.equal(computeCheckDigit('0016', 1), 'X');
});
