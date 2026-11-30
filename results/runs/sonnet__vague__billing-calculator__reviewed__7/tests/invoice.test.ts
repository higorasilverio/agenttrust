import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('basic with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds half up per line then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const line = { unitPrice: 0.15, quantity: 1, taxRatePercent: 50 };
    const r = calculateInvoice([line, line], { discountPercent: 10 });
    // gross 15: net 13.5->14, discount 1, tax 7 per line
    expect(r).toEqual({ subtotalCents: 30, discountCents: 2, taxCents: 14, totalCents: 42 });
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    const ok = { unitPrice: 1, quantity: 1 };
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.001, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]);
    bad([ok], { discountPercent: 101 });
    bad([ok], { discountPercent: -1 });
    bad([ok], { discountPercent: Infinity });
    bad(null);
  });
});
