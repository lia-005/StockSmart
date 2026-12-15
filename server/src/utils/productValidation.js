const { CATEGORIES, PROTECTED_PRODUCT_FIELDS } = require('./constants');
const { normalizeSku, validateSku } = require('./sku');

// Rs 10 crore expressed in paise: a sanity cap so later quantity x price maths stays safe.
const MAX_MONEY_PAISE = 10_000_000_000;
const MAX_THRESHOLD = 1_000_000;
const NAME_MAX = 150;

const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// Strict 24-hex check. (mongoose.isValidObjectId also accepts ANY 12-character string.)
const isValidObjectId = (id) => typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id);

/**
 * Validates the body of POST (create) or PUT (update) /api/products.
 *   partial=false -> create: name, sku, category, sellingPrice are required.
 *   partial=true  -> update: only the fields that are present are checked/changed;
 *                    `existing` (the saved product) supplies the missing half of the
 *                    sku/category pair when only one of them is sent.
 * Returns { data, errors }. `data` contains ONLY whitelisted, cleaned fields.
 */
function validateProductInput(rawBody, { partial = false, existing = null } = {}) {
  const body = isPlainObject(rawBody) ? rawBody : {};
  const errors = {};
  const data = {};

  // quantity / stockValue / owner can never be set from outside (see FR-04).
  PROTECTED_PRODUCT_FIELDS.forEach((field) => {
    if (has(body, field)) {
      errors[field] =
        field === 'owner'
          ? 'owner is set automatically from your login and cannot be provided'
          : `${field} cannot be set here; it changes only through stock movements`;
    }
  });

  const wants = (field) => !partial || has(body, field);

  if (wants('name')) {
    if (typeof body.name !== 'string' || body.name.trim() === '') errors.name = 'Name is required';
    else if (body.name.trim().length > NAME_MAX) errors.name = `Name must be at most ${NAME_MAX} characters`;
    else data.name = body.name.trim();
  }

  if (wants('category')) {
    if (typeof body.category !== 'string' || !CATEGORIES.includes(body.category)) {
      errors.category = `Category must be one of: ${CATEGORIES.join(', ')}`;
    } else data.category = body.category;
  }

  if (wants('sku')) {
    if (typeof body.sku !== 'string' || body.sku.trim() === '') errors.sku = 'SKU is required';
    else data.sku = normalizeSku(body.sku);
  }

  if (wants('sellingPrice')) {
    const v = body.sellingPrice;
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v > MAX_MONEY_PAISE) {
      errors.sellingPrice =
        'sellingPrice must be a whole number of paise, 0 or more (for example 15000 means Rs 150.00)';
    } else data.sellingPrice = v;
  }

  // Optional on create (model default is 5); validated whenever it is sent.
  if (has(body, 'lowStockThreshold')) {
    const v = body.lowStockThreshold;
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v > MAX_THRESHOLD) {
      errors.lowStockThreshold = 'lowStockThreshold must be a whole number, 0 or more';
    } else data.lowStockThreshold = v;
  }

  // SKU <-> category rule. Runs on create, and on update whenever sku OR category is sent.
  const skuOrCategoryTouched = !partial || has(body, 'sku') || has(body, 'category');
  if (skuOrCategoryTouched && !errors.sku && !errors.category) {
    const effectiveSku = data.sku ?? existing?.sku;
    const effectiveCategory = data.category ?? existing?.category;
    const problem = validateSku(effectiveSku, effectiveCategory);
    if (problem) errors.sku = problem;
  }

  return { data, errors };
}

module.exports = { validateProductInput, isValidObjectId, isPlainObject };
