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

  it('sums a line with no tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('applies a fractional tax rate exactly', () => {
    // 1999 cents * 8.25% = 164.9175 -> 165
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1999,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2164,
    });
  });

  it('avoids floating point drift on repeated prices', () => {
    // 19.99 * 3 = 59.97; 5997 cents * 7.5% = 449.775 -> 450
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 }]);
    expect(result.subtotalCents).toBe(5997);
    expect(result.taxCents).toBe(450);
    expect(result.totalCents).toBe(6447);
  });

  it('rounds half up on tax', () => {
    // 5 cents * 10% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 1,
      totalCents: 6,
    });
  });

  it('rounds half up on discount', () => {
    // 5 cents * 50% off = 2.5 -> discounted 3, discount 2
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 2,
      taxCents: 0,
      totalCents: 3,
    });
  });

  it('rounds each line to the cent before adding lines', () => {
    // Each line: 15 cents * 10% = 1.5 -> 2 cents, so 4 total.
    // Aggregating first would give 30 * 10% = 3.
    const result = calculateInvoice([
      { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(4);
    expect(result.totalCents).toBe(34);
  });

  it('applies the discount before tax', () => {
    // 10000 cents, 10% off -> 9000 discounted, 10% tax -> 900
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('uses each line’s own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(result.taxCents).toBe(50 + 100 + 0);
    expect(result.totalCents).toBe(3000 + 150);
  });

  it('keeps total equal to subtotal minus discount plus tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 6.125 },
        { unitPrice: 0.01, quantity: 13, taxRatePercent: 13 },
      ],
      { discountPercent: 12.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });

  describe('invalid input', () => {
    it.each([
      ['non-array items', () => calculateInvoice(null as unknown as never[])],
      ['null item', () => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['tax rate above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ])('throws RangeError for %s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
