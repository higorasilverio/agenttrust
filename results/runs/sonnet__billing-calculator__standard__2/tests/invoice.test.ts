import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
  });

  it('rounds half up for tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83); // 82.5
    expect(r.totalCents).toBe(1083);
  });

  it('rounds half up for discount and taxes the discounted amount', () => {
    // 450 * 5% = 22.5 -> 23 ; 427 * 10% = 42.7 -> 43
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 5 });
    expect(r).toEqual({ subtotalCents: 450, discountCents: 23, taxCents: 43, totalCents: 470 });
  });

  it('rounds down below half', () => {
    const r = calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(22); // 22.45
  });

  it('rounds per line, not on sums', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2); // 0.5 -> 1 each
  });

  it('handles 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('allows zero price', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 1 }]).totalCents).toBe(0);
  });

  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ ...ok, unitPrice: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: NaN }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: 0 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: -2 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('does not mutate input', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 8.25 }];
    const opts = { discountPercent: 10 };
    const ci = JSON.parse(JSON.stringify(items));
    const co = JSON.parse(JSON.stringify(opts));
    calculateInvoice(items, opts);
    expect(items).toEqual(ci);
    expect(opts).toEqual(co);
  });
});
