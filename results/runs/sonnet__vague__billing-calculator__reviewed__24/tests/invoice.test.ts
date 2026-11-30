import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes basic line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165,
    });
  });
  it('is exact for float-problem prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds half up per line', () => {
    // 0.10 * 5% = 0.5 cent -> 1 cent per line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    // 15c * 50% = 7.5 -> 8 discount; net 7; tax 10% = 0.7 -> 1
    const r = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 15, discountCents: 8, taxCents: 1, totalCents: 8 });
  });
  it('sums per-line discount rounding', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.05, quantity: 1 }));
    expect(calculateInvoice(items, { discountPercent: 10 }).discountCents).toBe(3);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: Infinity })).toThrow(RangeError);
  });
});
