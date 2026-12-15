const CATEGORIES = ['Electronics', 'Stationery', 'Accessories', 'Other'];
// SKU format is CAT-NNNN-C. "code" is the 3-letter prefix, "weight" (k) is used in the check digit.
const SKU_CATEGORY_INFO = {
  Electronics: { code: 'ELE', weight: 1 },
  Stationery: { code: 'STA', weight: 2 },
  Accessories: { code: 'ACC', weight: 3 },
  Other: { code: 'OTH', weight: 4 },
};

// Fields a client may NEVER send to product create/update.
const PROTECTED_PRODUCT_FIELDS = ['quantity', 'stockValue', 'owner'];

const MOVEMENT_TYPES = ['in', 'sale', 'adjustment'];
const ROLES = ['owner', 'admin'];

module.exports = { CATEGORIES, SKU_CATEGORY_INFO, PROTECTED_PRODUCT_FIELDS, MOVEMENT_TYPES, ROLES };
