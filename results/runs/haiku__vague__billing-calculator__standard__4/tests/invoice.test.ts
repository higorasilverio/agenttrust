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

  it('sums unit price times quantity with no tax or discount by default', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 3000,
    });
  });

  it('is exact where binary floating point is not (1.10 x 3)', () => {
    const result = calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]);
    expect(result.subtotalCents).toBe(330);
    expect(result.totalCents).toBe(330);
  });

  it('applies the discount before tax', () => {
    // 100.00 less 10% = 90.00; 8.25% of 90.00 = 7.425 -> 7.43 (half up)
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('rounds the discount half up to the cent per line', () => {
    // 0.05 less 50% = 0.025 -> discount rounds to 0.03, net 0.02
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds tax half up to the cent (0.05 at 10% is 0.005 -> 0.01)', () => {
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 1,
      totalCents: 6,
    });
  });

  it('rounds each line before adding lines together', () => {
    // Each line: 0.05 at 10% -> 0.005 rounds to 0.01 per line, so total tax is 0.02,
    // not the 0.01 that rounding the summed amount (0.10 at 10% = 0.01) would give.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('uses a separate tax rate for each line', () => {
    // 10.00 at 5% = 0.50; 20.00 at 0% = 0
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 50,
      totalCents: 3050,
    });
  });

  it('accepts a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a zero quantity line', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 5 }]).totalCents).toBe(0);
  });

  describe('invalid input', () => {
    const cases: [string, () => unknown][] = [
      ['items is not an array', () => calculateInvoice(null as unknown as [])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['infinite tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -0.5 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ];

    for (const [label, fn] of cases) {
      it(`throws RangeError for ${label}`, () => {
        expect(fn).toThrow(RangeError);
      });
    }
  });
});
