import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('handles float-prone prices exactly', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 82.5c -> 83
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line separately then sums', () => {
    // each line: 0.10 * 5% = 0.5c -> 1; two lines -> 2 (not 1)
    const l = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([l, l]).taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 15 });
    // gross 3998, discount 599.7 -> 600, net 3398, tax 339.8 -> 340
    expect(r).toEqual({ subtotalCents: 3998, discountCents: 600, taxCents: 340, totalCents: 3738 });
  });
  it('supports 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ ...ok, unitPrice: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: 1.005 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: NaN }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: Infinity })).toThrow(RangeError);
  });
});
