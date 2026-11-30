import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for float-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('rounds half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 2.25 }]);
    expect(r.taxCents).toBe(23); // 22.5 -> 23
    const r2 = calculateInvoice([{ unitPrice: 10.01, quantity: 1, taxRatePercent: 10 }]);
    expect(r2.taxCents).toBe(100); // 100.1 -> 100
  });
  it('does not re-round sums', () => {
    const items = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2); // 0.5 -> 1 each
  });
  it('applies discount then tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 20000, discountCents: 2000, taxCents: 1485, totalCents: 19485 });
  });
  it('rounds discount half up', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (u: number, q = 1, t?: number) => () =>
      calculateInvoice([{ unitPrice: u, quantity: q, taxRatePercent: t }]);
    expect(bad(-1)).toThrow(RangeError);
    expect(bad(NaN)).toThrow(RangeError);
    expect(bad(Infinity)).toThrow(RangeError);
    expect(bad(1, 0)).toThrow(RangeError);
    expect(bad(1, 1.5)).toThrow(RangeError);
    expect(bad(1, -2)).toThrow(RangeError);
    expect(bad(1, 1, -1)).toThrow(RangeError);
    expect(bad(1, 1, Infinity)).toThrow(RangeError);
    for (const d of [-1, 101, NaN, Infinity]) {
      expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
    }
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    const opts = { discountPercent: 5 };
    calculateInvoice(items, opts);
    expect(items).toEqual(copy);
    expect(opts).toEqual({ discountPercent: 5 });
  });
});
