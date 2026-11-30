import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('rounds half up per line', () => {
    // 0.10 * 5% = 0.5 cent -> 1 per line
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    const r = calculateInvoice([line, line]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
  it('rounds discounted lines half up', () => {
    // 0.05 * 50% = 2.5 cents -> 3
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(3);
    expect(r.discountCents).toBe(2);
  });
  it('uses per-line tax rates', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(2083);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.234, quantity: 1 }]);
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
