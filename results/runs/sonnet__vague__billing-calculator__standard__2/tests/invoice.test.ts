import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds half up per line after discount, then tax', () => {
    // 5c with 10% off = 4.5c -> 5c; tax 10% of 5c = 0.5c -> 1c
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 5, discountCents: 0, taxCents: 1, totalCents: 6,
    });
  });
  it('sums per-line rounding rather than rounding the total', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('applies different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(1000);
    expect(r.totalCents).toBe(21000);
  });
  it('applies 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 500, discountCents: 500, taxCents: 0, totalCents: 0 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 12.34, quantity: 7, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.001, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]);
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 });
    bad(null);
  });
});
