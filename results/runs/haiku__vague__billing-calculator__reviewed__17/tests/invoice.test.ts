import { describe, expect, it } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes a simple untaxed, undiscounted line in cents', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('is exact for decimal prices that are inexact in floating point', () => {
    // 0.29 * 3 is 0.8699999... in floating point; the answer must be 87 cents.
    const result = calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]);
    expect(result.subtotalCents).toBe(87);
    expect(result.totalCents).toBe(87);
  });

  it('applies line tax with half-up rounding (8.25% on 19.99)', () => {
    // 1999 * 8.25% = 164.9175 -> 165 cents
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1999,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2164,
    });
  });

  it('accepts tax rates with more than two decimals (8.875%)', () => {
    // 10000 * 8.875% = 887.5 -> 888 cents
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(888);
  });

  it('rounds an exact half cent up', () => {
    // 5 cents * 50% = 2.5 -> 3 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(3);
    expect(result.totalCents).toBe(8);
  });

  it('rounds each line before summing, not the total', () => {
    // Each line: 2.5 -> 3 cents, so two lines give 6 (rounding the sum would give 5).
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(6);
  });

  it('applies the discount to each line before tax', () => {
    // 100.00 with 10% off -> 90.00 net; 10% tax on 90.00 -> 9.00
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

  it('rounds the discount half up per line', () => {
    // 5 cents * 50% off = 2.5 -> discount 3 cents, net 2 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
    expect(result.totalCents).toBe(2);
  });

  it('gives a zero total for a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 42.5, quantity: 3, taxRatePercent: 7 }], {
        discountPercent: 100,
      }),
    ).toEqual({
      subtotalCents: 12750,
      discountCents: 12750,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('uses a different tax rate per line', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(50);
    expect(result.totalCents).toBe(2050);
  });

  it('keeps total = subtotal - discount + tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 8.875 },
        { unitPrice: 0.99, quantity: 13, taxRatePercent: 6.5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });

  describe('invalid input throws RangeError', () => {
    it.each<[string, () => unknown]>([
      ['items not an array', () => calculateInvoice(null as unknown as LineItem[])],
      ['null item', () => calculateInvoice([null as unknown as LineItem])],
      ['NaN price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['negative price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ])('%s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
