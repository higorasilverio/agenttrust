import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }, { unitPrice: 1.1, quantity: 1 }]);
    expect(r).toEqual({ subtotalCents: 6107, discountCents: 0, taxCents: 0, totalCents: 6107 });
  });
});

describe('discount and tax', () => {
  it('applies discount per line, rounding half up', () => {
    // 10.05 * 10% = 100.5c -> 101 per line; two lines -> 202
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }, { unitPrice: 10.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.subtotalCents).toBe(2010);
    expect(r.discountCents).toBe(202);
    expect(r.totalCents).toBe(1808);
  });
  it('taxes the discounted line, rounding half up per line', () => {
    // 1000c, 10% off -> 900; 8.25% of 900 = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds tax per line, not on the sum', () => {
    // each 10c at 5% = 0.5 -> 1; three lines -> 3 (sum-first would give 2)
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([line, line, line]).taxCents).toBe(3);
  });
  it('uses each line own tax rate, default 0', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(300);
  });
  it('handles exact half cases without float error', () => {
    // 0.29 at 50% = 14.5 -> 15
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(15);
    // 1.15 -> 115c * 10% = 11.5 -> 12
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(12);
  });
  it('100% discount leaves nothing to tax', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});

describe('validation', () => {
  const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
  it('rejects bad prices', () => {
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });
  it('rejects bad quantities', () => {
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });
  it('rejects bad tax rates', () => {
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });
  it('rejects bad discounts', () => {
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad([], { discountPercent: NaN })).toThrow(RangeError);
  });
  it('rejects non-array items', () => {
    expect(bad(null)).toThrow(RangeError);
  });
});
