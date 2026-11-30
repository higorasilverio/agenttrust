import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line', () => {
    expect(calculateInvoice([{ unitPrice: 10.99, quantity: 3 }])).toEqual({
      subtotalCents: 3297, discountCents: 0, taxCents: 0, totalCents: 3297,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
  });
  it('rounds tax half up per line', () => {
    // 0.10 * 5% = 0.005 -> 1 cent on each line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax, rounded half up', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(4);
  });
  it('taxes the discounted amount with fractional rate', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 743, totalCents: 9743 });
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 }, { unitPrice: 5.01, quantity: 7 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it.each([
    [[{ unitPrice: -1, quantity: 1 }], {}],
    [[{ unitPrice: 1.005, quantity: 1 }], {}],
    [[{ unitPrice: NaN, quantity: 1 }], {}],
    [[{ unitPrice: Infinity, quantity: 1 }], {}],
    [[{ unitPrice: 1, quantity: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1.5 }], {}],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
  ])('throws RangeError for invalid input %#', (items, opts) => {
    expect(() => calculateInvoice(items as any, opts)).toThrow(RangeError);
  });
});
