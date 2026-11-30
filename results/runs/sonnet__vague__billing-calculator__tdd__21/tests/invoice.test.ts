import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('computes subtotal in exact cents (no float error)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 3 }]);
    expect(r).toEqual({ subtotalCents: 6027, discountCents: 0, taxCents: 0, totalCents: 6027 });
  });
  it('returns zeros for empty items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('applies discount per line, rounding half up', () => {
    // 1.05 * 50% = 52.5 -> 53 per line; two lines -> 106 (not 105)
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1 }, { unitPrice: 1.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(106);
    expect(r.totalCents).toBe(210 - 106);
  });
  it('applies tax per line after discount, rounding half up per line', () => {
    // 10.00 with 10% off = 900; tax 8.25% = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds tax half up on each line then sums', () => {
    // 0.10 at 5% = 0.5 -> 1 each; three lines -> 3
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  it('handles float-hostile cases exactly', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(6);
    expect(calculateInvoice([{ unitPrice: 0.3, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(2);
    expect(calculateInvoice([{ unitPrice: 2.9, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(145);
  });
  it('100% discount yields zero total', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  describe('invalid input throws RangeError', () => {
    const run = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    it.each([
      ['negative price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('%s', (_n, items) => {
      expect(run(items)).toThrow(RangeError);
    });
    it.each([-1, 101, NaN, Infinity])('discount %s', (d) => {
      expect(run([{ unitPrice: 1, quantity: 1 }], { discountPercent: d })).toThrow(RangeError);
    });
    it('non-array items', () => {
      expect(run(null)).toThrow(RangeError);
    });
  });
});
