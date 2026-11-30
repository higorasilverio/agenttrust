import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line', () => {
    expect(calculateInvoice([{ unitPrice: 10.5, quantity: 2 }])).toEqual({
      subtotalCents: 2100, discountCents: 0, taxCents: 0, totalCents: 2100,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });
  it('rounds tax half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    // net 904.5 -> 905 (half up), discount 100, tax 74.66 -> 75
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 75, totalCents: 980 });
  });
  it('sums rounded lines with different rates', () => {
    const r = calculateInvoice([
      { unitPrice: 1.0, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 2.0, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(10);
    expect(r.totalCents).toBe(310);
  });
  it('handles 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 500, discountCents: 500, taxCents: 0, totalCents: 0 });
  });
  it('handles zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it.each([
    [[{ unitPrice: -1, quantity: 1 }]],
    [[{ unitPrice: 1.005, quantity: 1 }]],
    [[{ unitPrice: NaN, quantity: 1 }]],
    [[{ unitPrice: Infinity, quantity: 1 }]],
    [[{ unitPrice: 1, quantity: 1.5 }]],
    [[{ unitPrice: 1, quantity: -1 }]],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError on invalid item %j', (items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });
  it.each([-1, 101, NaN, Infinity])('throws on discount %s', (d) => {
    expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
  });
  it('throws on non-array items', () => {
    expect(() => calculateInvoice(null as never)).toThrow(RangeError);
  });
});
