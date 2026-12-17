const roundHalfUp = (value) => Math.floor(value + 0.5);

function calculateGst(taxable, gstRate, supplyType) {
  if (!Number.isSafeInteger(taxable) || taxable < 0) {
    throw new Error('Taxable amount must be a non-negative integer');
  }
  if (!Number.isSafeInteger(gstRate) || gstRate < 0) {
    throw new Error('GST rate must be a non-negative integer');
  }
  if (!['intra', 'inter'].includes(supplyType)) {
    throw new Error('Supply type must be intra or inter');
  }

  const gstAmount = roundHalfUp((taxable * gstRate) / 100);
  if (supplyType === 'inter') {
    return { cgst: 0, sgst: 0, igst: gstAmount, gstAmount };
  }

  const cgst = roundHalfUp((taxable * gstRate) / 200);
  return { cgst, sgst: gstAmount - cgst, igst: 0, gstAmount };
}

module.exports = { roundHalfUp, calculateGst };
