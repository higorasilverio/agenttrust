import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('computes subtotal in exact cents (no float error)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 3 },
    ]);
    expect(r.subtotalCents).toBe(30 + 5997);
    expect(r.totalCents).toBe(6027);
  });

  it('rounds tax half up on each line, then adds', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  it('uses a separate tax rate per line, default 0', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  it('applies discount per line before tax, half up', () => {
    // base 5c, 10% = 0.5c -> 1c discount, net 4c, tax 50% = 2c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });

  it('sums per-line discounts', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });

  it('handles 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('is exact where floats would round wrong', () => {
    const r = calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(12); // 11.5 -> 12
  });

  it('throws RangeError on invalid input', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.5 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
