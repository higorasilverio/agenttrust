import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for 19.99 x 3', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('rounds discount half up', () => {
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(23);
    expect(r.totalCents).toBe(450 - 23);
  });
  it('rounds down below half', () => {
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
  });
  it('computes tax on discounted amount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds per line, not on sums', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    calculateInvoice(items, { discountPercent: 10 });
    expect(items).toEqual(copy);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 0 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([], { discountPercent: NaN })).toThrow(RangeError);
  });
});
