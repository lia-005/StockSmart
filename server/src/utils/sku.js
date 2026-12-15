const { SKU_CATEGORY_INFO } = require('./constants');

// Format: CAT-NNNN-C   e.g. ELE-0042-3
const SKU_PATTERN = /^([A-Z]{3})-(\d{4})-([0-9X])$/;

const normalizeSku = (value) => String(value).trim().toUpperCase();

// S = 1*d1 + 2*d2 + 3*d3 + 4*d4 + 5*k   (k = category weight)
// check digit = S mod 11, and 10 is written as "X".
function computeCheckDigit(fourDigits, weight) {
  const s =
    fourDigits.split('').reduce((sum, ch, index) => sum + (index + 1) * Number(ch), 0) + 5 * weight;
  const c = s % 11;
  return c === 10 ? 'X' : String(c);
}

// Returns null when the SKU is valid for the category, otherwise a human-readable message.
// Order of checks: format -> prefix matches category -> check digit.
function validateSku(sku, category) {
  const info = SKU_CATEGORY_INFO[category];
  if (!info) return 'Category must be set to a valid value before the SKU can be checked';

  const match = SKU_PATTERN.exec(normalizeSku(sku));
  if (!match) return 'SKU must look like CAT-NNNN-C, for example ELE-0042-3';

  const [, prefix, digits, checkDigit] = match;
  if (prefix !== info.code) {
    return `SKU prefix "${prefix}" does not match category "${category}" (expected "${info.code}")`;
  }

  const expected = computeCheckDigit(digits, info.weight);
  if (checkDigit !== expected) {
    return `Invalid SKU check digit: expected "${expected}" for ${prefix}-${digits}`;
  }
  return null;
}

module.exports = { normalizeSku, computeCheckDigit, validateSku };
