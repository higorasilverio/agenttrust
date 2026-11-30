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

  it('computes a single untaxed, undiscounted line', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('rounds half up on tax: 10.00 at 8.25% is 82.5 cents -> 83', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('applies discount before tax', () => {
    // 1000 cents, 10% off -> 900 net, 10% tax on 900 = 90 exactly.
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds the discount half up', () => {
    // 5 cents with 50% off -> discount 2.5 -> 3 cents, net 2.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds tax per line before adding lines', () => {
    // Each line: 5 cents at 10% = 0.5 -> 1 cent. Two lines -> 2 cents (not 1).
    expect(
      calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]),
    ).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 2,
      totalCents: 12,
    });
  });

  it('uses each line\'s own tax rate', () => {
    expect(
      calculateInvoice([
        { unitPrice: 1, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 1, quantity: 1, taxRatePercent: 0 },
        { unitPrice: 1, quantity: 2, taxRatePercent: 10 },
      ]),
    ).toEqual({
      subtotalCents: 400,
      discountCents: 0,
      taxCents: 5 + 0 + 20,
      totalCents: 425,
    });
  });

  it('handles fractional discount percentages exactly', () => {
    // 100 cents at 12.5% off -> discount 12.5 -> 13, net 87.
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 12.5 })).toEqual({
      subtotalCents: 100,
      discountCents: 13,
      taxCents: 0,
      totalCents: 87,
    });
  });

  it('uses defaults when options and rates are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 2 }], {})).toEqual({
      subtotalCents: 500,
      discountCents: 0,
      taxCents: 0,
      totalCents: 500,
    });
  });

  it('accepts a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 4, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 400,
      discountCents: 400,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a zero quantity line', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 7 }]).totalCents).toBe(0);
  });

  describe('invalid input', () => {
    const bad: Array<[string, () => unknown]> = [
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ];

    for (const [name, fn] of bad) {
      it(`throws RangeError for ${name}`, () => {
        expect(fn).toThrow(RangeError);
      });
    }
  });
});
