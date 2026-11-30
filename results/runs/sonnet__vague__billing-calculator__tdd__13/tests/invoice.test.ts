import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
    expect(r.totalCents).toBe(5997);
  });
});

describe('discount and tax', () => {
  it('applies discount per line, rounding half up', () => {
    // 1005 * 10% = 100.5 -> 101
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 0, totalCents: 904 });
  });
  it('taxes the discounted line with its own rate, rounding half up', () => {
    // 904 * 8.25% = 74.58 -> 75
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(75);
    expect(r.totalCents).toBe(979);
  });
  it('rounds each line separately then sums', () => {
    // each: 10 cents * 5% = 0.5 -> 1; three lines -> 3 (not round(1.5)=2)
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    const r = calculateInvoice([line, line, line]);
    expect(r.taxCents).toBe(3);
    expect(r.totalCents).toBe(33);
  });
  it('is exact on half-cent boundaries', () => {
    // 145 * 10% = 14.5 -> 15
    expect(calculateInvoice([{ unitPrice: 1.45, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(15);
    // 8 * 8.875% = 0.71 -> 1
    expect(calculateInvoice([{ unitPrice: 0.08, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(1);
    // 1 * 50% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
  });
  it('100% discount zeroes the line', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});

describe('validation', () => {
  const bad = (items: any[], opts?: any) => () => calculateInvoice(items, opts);
  it('rejects invalid prices', () => {
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });
  it('rejects invalid quantities', () => {
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });
  it('rejects invalid tax rates', () => {
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });
  it('rejects invalid discounts', () => {
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: 100.1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: NaN })).toThrow(RangeError);
  });
  it('accepts zero quantity and boundary discounts', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});
