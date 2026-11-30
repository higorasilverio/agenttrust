import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('avoids floating point errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });

  it('rounds tax half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }, // 8.25 -> 8
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5 -> 1
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });

  it('sums rounded lines rather than rounding the sum', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
  });

  it('applies discount per line before tax', () => {
    // 1005 * 0.9 = 904.5 -> 905 ; tax 10% of 905 = 90.5 -> 91
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 91, totalCents: 996 });
  });

  it('supports 100% discount and fractional percents', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });

  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 7.5 }], { discountPercent: 15 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('throws RangeError on invalid input', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    const ok = { unitPrice: 1, quantity: 1 };
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: Infinity })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
