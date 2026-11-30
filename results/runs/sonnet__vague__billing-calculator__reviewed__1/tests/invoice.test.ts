import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 3000, discountCents: 0, taxCents: 248, totalCents: 3248,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 15, discountCents: 2, taxCents: 1, totalCents: 14 });
  });
  it('supports 100% discount and fractional rates', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 8.875 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(888);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
