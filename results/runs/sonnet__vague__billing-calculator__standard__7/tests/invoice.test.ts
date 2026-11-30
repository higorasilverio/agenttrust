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
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 1999, discountCents: 200, taxCents: 180, totalCents: 1979,
    });
  });
  it('supports different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(2100);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.005, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]);
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: Infinity });
    bad(null);
  });
});
