import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('computes subtotal in exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
  it('applies per-line tax, rounding half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(202);
  });
  it('handles fractional tax rate exactly', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(51);
  });
  it('applies discount per line before tax, rounding each line', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });
  it('sums per-line discounts (not discount of sum)', () => {
    const items = [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 10 }).discountCents).toBe(2);
  });
  it('tax is computed on discounted line', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.234, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: Infinity, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: NaN }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]);
    bad([], { discountPercent: -1 });
    bad([], { discountPercent: 101 });
    bad([], { discountPercent: NaN });
  });
});
