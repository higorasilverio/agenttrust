import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }, { unitPrice: 0.29, quantity: 1 }]);
    expect(r.subtotalCents).toBe(6026);
    expect(r.totalCents).toBe(6026);
  });
});

describe('discount', () => {
  it('applies discount to each line, rounding half up per line', () => {
    // 10.05 * 50% = 5.025 -> 5.03 (discounted), discount 5.02
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 502, taxCents: 0, totalCents: 503 });
  });
  it('rounds each line separately, not the sum', () => {
    // each line: 5c * 90% = 4.5c -> 5c ; two lines -> 10, not round(9)
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.totalCents).toBe(10);
    expect(r.discountCents).toBe(0);
  });
  it('100% discount makes everything free', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});

describe('tax', () => {
  it('taxes each line with its own rate, half up', () => {
    // 100c * 8.25% = 8.25c -> 8 ; 10c * 5% = 0.5c -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });
  it('is exact where floating point would round down', () => {
    // 15c * 10% = 1.5c -> 2
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(2);
    // 2675c * 1% = 26.75c -> 27
    expect(calculateInvoice([{ unitPrice: 26.75, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(27);
    // 2010c * 8.25% = 165.825c -> 166
    expect(calculateInvoice([{ unitPrice: 20.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(166);
    // 1.005-style exact half: 201c * 2.5% = 5.025c -> 5 ; 200c*2.5%=5 exactly
    expect(calculateInvoice([{ unitPrice: 0.2, quantity: 1, taxRatePercent: 2.5 }]).taxCents).toBe(1);
  });
  it('combines discount then tax', () => {
    // 100.00 * 0.85 = 85.00 ; tax 8.25% = 7.0125 -> 7.01
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 15 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1500, taxCents: 701, totalCents: 9201 });
  });
});

describe('validation', () => {
  const bad = (items: any, options?: any) => () => calculateInvoice(items, options);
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
    expect(bad([], { discountPercent: 100.5 })).toThrow(RangeError);
    expect(bad([], { discountPercent: NaN })).toThrow(RangeError);
  });
  it('rejects non-array items', () => {
    expect(bad(null)).toThrow(RangeError);
  });
});
