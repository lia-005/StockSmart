const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateGst, roundHalfUp } = require('../src/utils/gst');

test('intra-state GST is split equally between CGST and SGST', () => {
  assert.deepEqual(calculateGst(10000, 18, 'intra'), {
    cgst: 900,
    sgst: 900,
    igst: 0,
    gstAmount: 1800,
  });
});

test('inter-state GST is charged only as IGST', () => {
  assert.deepEqual(calculateGst(10000, 12, 'inter'), {
    cgst: 0,
    sgst: 0,
    igst: 1200,
    gstAmount: 1200,
  });
});

test('GST rounding uses half-up integer paise rounding', () => {
  assert.equal(roundHalfUp(0.5), 1);
  assert.deepEqual(calculateGst(333, 12, 'intra'), {
    cgst: 20,
    sgst: 20,
    igst: 0,
    gstAmount: 40,
  });
});
