import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for 19.99 x 3', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('0.29 x 100 is 2900', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
  });
  it('rounds half up for tax and discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 2.25 }).discountCents).toBe(23);
    expect(calculateInvoice([{ unitPrice: 2, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(17);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 2.24 }).discountCents).toBe(22);
  });
  it('rounds per line, not on sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies tax after discount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 9 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    for (const q of [0, -1, 1.5, NaN]) expect(bad([{ unitPrice: 1, quantity: q }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    for (const d of [-1, 100.01, NaN]) expect(bad([], { discountPercent: d })).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 10 };
    const copy = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(copy);
  });
});
