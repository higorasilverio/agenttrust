import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for empty items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('returns whole cents for simple line', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997,
    });
  });
  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('applies tax rate with half-up rounding (.5 rounds up)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('rounds tax per line, then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
    expect(r.totalCents).toBe(31000);
  });
  it('handles fractional tax rate like 8.25', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('applies discount before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('applies discount to each line (rounded half up per line)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(6);
    expect(r.subtotalCents).toBe(10);
    expect(r.discountCents).toBe(4);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 12.34, quantity: 7, taxRatePercent: 8.25 }, { unitPrice: 0.99, quantity: 13, taxRatePercent: 5 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('100% discount gives zero tax and total', () => {
    const r = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });
  it('quantity 0 is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('results are integers', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 7.77 }], { discountPercent: 33.3 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
  it('handles large quantities exactly', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1_000_000 }]).subtotalCents).toBe(1_999_000_000);
  });

  describe('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    it('negative price', () => expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError));
    it('more than 2 decimals', () => expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError));
    it('NaN price', () => expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError));
    it('Infinity price', () => expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError));
    it('missing price', () => expect(bad([{ quantity: 1 }])).toThrow(RangeError));
    it('string price', () => expect(bad([{ unitPrice: '1', quantity: 1 }])).toThrow(RangeError));
    it('negative quantity', () => expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError));
    it('fractional quantity', () => expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError));
    it('NaN quantity', () => expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError));
    it('missing quantity', () => expect(bad([{ unitPrice: 1 }])).toThrow(RangeError));
    it('negative tax', () => expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError));
    it('NaN tax', () => expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError));
    it('Infinity tax', () => expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError));
    it('discount < 0', () => expect(bad([], { discountPercent: -1 })).toThrow(RangeError));
    it('discount > 100', () => expect(bad([], { discountPercent: 100.01 })).toThrow(RangeError));
    it('discount NaN', () => expect(bad([], { discountPercent: NaN })).toThrow(RangeError));
    it('items not array', () => expect(bad(null)).toThrow(RangeError));
    it('null item', () => expect(bad([null])).toThrow(RangeError));
    it('invalid options validated even with no items', () => expect(bad([], { discountPercent: 150 })).toThrow(RangeError));
    it('amount beyond safe integer range', () =>
      expect(bad([{ unitPrice: 90071992547409.91, quantity: 1000 }])).toThrow(RangeError));
    it('huge price', () => expect(bad([{ unitPrice: 1e300, quantity: 1 }])).toThrow(RangeError));
    it('total overflow via tax only', () =>
      expect(bad([{ unitPrice: 50000000000000, quantity: 1, taxRatePercent: 100000 }])).toThrow(RangeError));
  });
});
