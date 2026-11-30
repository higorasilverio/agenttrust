import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('multiplies price by quantity, in cents, exactly', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: Array<[string, () => unknown]> = [
    ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['3-decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['discount below 0', () => calculateInvoice([ok], { discountPercent: -0.1 })],
    ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.1 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['non-array items', () => calculateInvoice(undefined as never)],
  ];
  it.each(bad)('throws RangeError for %s', (_name, fn) => {
    expect(fn).toThrow(RangeError);
  });
  it('accepts zero quantity and boundary discounts', () => {
    expect(calculateInvoice([{ ...ok, quantity: 0 }], { discountPercent: 0 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('discount and tax', () => {
  it('applies discount per line (rounded half up) before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    // discount 100.5 -> 101; net 904; tax 90.4 -> 90
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 90, totalCents: 994 });
  });
  it('rounds tax half up on each line and sums the lines', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    // each: 0.5 -> 1
    expect(calculateInvoice(items).taxCents).toBe(3);
  });
  it('uses each line own tax rate, default 0, fractional rates', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(825);
    expect(r.totalCents).toBe(20825);
  });
  it('rounds each line discount individually', () => {
    const items = [1, 2].map(() => ({ unitPrice: 0.05, quantity: 1 }));
    // 5 cents * 50% = 2.5 -> 3 each
    expect(calculateInvoice(items, { discountPercent: 50 }).discountCents).toBe(6);
  });
  it('100% discount zeroes everything', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2997, discountCents: 2997, taxCents: 0, totalCents: 0 });
  });
  it('is exact where floating point is not', () => {
    const r = calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 115, discountCents: 0, taxCents: 12, totalCents: 127 });
  });
});
