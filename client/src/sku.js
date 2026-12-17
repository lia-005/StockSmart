const SKU_CATEGORY_INFO = {
  Electronics: { code: "ELE", weight: 1 },
  Stationery: { code: "STA", weight: 2 },
  Accessories: { code: "ACC", weight: 3 },
  Other: { code: "OTH", weight: 4 }
};

// Keep in sync with server/src/utils/sku.js: S = sum((index + 1) * digit) + 5 * weight;
export function computeCheckDigit(fourDigits, weight) {
  const sum =
    fourDigits.split("").reduce((total, digit, index) => {
      return total + (index + 1) * Number(digit);
    }, 0) +
    5 * weight;
  const digit = sum % 11;
  return digit === 10 ? "X" : String(digit);
}

export function completeSkuCheckDigit(value, category) {
  const info = SKU_CATEGORY_INFO[category];
  if (!info || typeof value !== "string") return value;

  const match = /^([A-Z]{3})-(\d{4})(?:-([0-9X]))?$/i.exec(value.trim());
  if (!match) return value;

  const [, prefix, digits] = match;
  return `${prefix.toUpperCase()}-${digits}-${computeCheckDigit(digits, info.weight)}`;
}
