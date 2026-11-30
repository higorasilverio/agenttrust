import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal exactly with no tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('avoids floating point drift (19.99 x 3)', () => {
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(result.subtotalCents).toBe(5997);
    expect(result.totalCents).toBe(5997);
  });

  it('applies the discount before tax', () => {
    // 100.00 less 10% = 90.00; tax 8.25% of 90.00 = 7.425 -> 743 cents (half up)
    expect(
      calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 10 },
      ),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('rounds tax half up to the cent on each line', () => {
    // 0.05 at 10% = 0.5 cent -> 1 cent
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]),
    ).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 1,
      totalCents: 6,
    });
  });

  it('rounds each line before adding lines together', () => {
    // Each line's 0.5 cent tax rounds to 1 cent, so the invoice tax is 2 cents,
    // not the 1 cent that rounding the combined 1.0 cent subtotal would give.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('rounds the line discount half up', () => {
    // 0.05 less 10% = 0.005 -> discount rounds to 1 cent, taxable 4 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 5,
      discountCents: 1,
      taxCents: 0,
      totalCents: 4,
    });
  });

  it('supports tax rates with more than two decimals in percent', () => {
    // 10.00 at 0.125% = 0.0125 -> 1 cent
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 0.125 }]);
    expect(result.taxCents).toBe(1);
  });

  it('accepts a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('%s', (_label, items) => {
      expect(() => calculateInvoice(items as never)).toThrow(RangeError);
    });

    it.each([
      ['discount above 100', 101],
      ['negative discount', -1],
      ['NaN discount', NaN],
    ])('%s', (_label, discountPercent) => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });
});
