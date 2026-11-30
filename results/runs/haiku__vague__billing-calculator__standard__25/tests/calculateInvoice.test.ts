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

  it('computes a single untaxed, undiscounted line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('applies tax per line and rounds half up', () => {
    // 1000 cents * 8.25% = 82.5 cents -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('applies the discount before tax', () => {
    // 3000 cents, 10% off -> 300 discount, net 2700, 8% tax -> 216
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 3000,
      discountCents: 300,
      taxCents: 216,
      totalCents: 2916,
    });
  });

  it('rounds the discount half up', () => {
    // 5 cents, 50% off -> 2.5 cents discount rounds to 3, net 2
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds tax on each line before summing lines', () => {
    // Each line: 5 cents * 10% = 0.5 -> 1 cent. Summed: 2 cents (not 1).
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ];
    expect(calculateInvoice(items)).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 2,
      totalCents: 12,
    });
  });

  it('handles tax rates with more than two decimal places', () => {
    // 1000 * 8.125% = 81.25 -> 81; 1000 * 8.875% = 88.75 -> 89
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.125 }]).taxCents).toBe(81);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(89);
  });

  it('is exact for values that are inexact in binary floating point', () => {
    // 0.1 * 3 is 0.30000000000000004 in JS floats; the invoice must be 30 cents.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100, taxRatePercent: 7 }])).toEqual({
      subtotalCents: 700,
      discountCents: 0,
      taxCents: 49,
      totalCents: 749,
    });
  });

  it('treats a 100% discount as making the invoice free before tax', () => {
    expect(
      calculateInvoice([{ unitPrice: 25, quantity: 2, taxRatePercent: 5 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 5000,
      discountCents: 5000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('sums total as subtotal minus discount plus tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 6.5 },
        { unitPrice: 4.5, quantity: 7, taxRatePercent: 0 },
        { unitPrice: 0.01, quantity: 1, taxRatePercent: 13 },
      ],
      { discountPercent: 12.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });

  describe('invalid input throws RangeError', () => {
    const valid: LineItem = { unitPrice: 1, quantity: 1, taxRatePercent: 1 };

    it.each<[string, unknown]>([
      ['items not an array', 'nope'],
      ['item not an object', [null]],
      ['negative unit price', [{ ...valid, unitPrice: -1 }]],
      ['NaN unit price', [{ ...valid, unitPrice: NaN }]],
      ['infinite unit price', [{ ...valid, unitPrice: Infinity }]],
      ['unit price with three decimals', [{ ...valid, unitPrice: 1.005 }]],
      ['fractional quantity', [{ ...valid, quantity: 1.5 }]],
      ['negative quantity', [{ ...valid, quantity: -1 }]],
      ['negative tax rate', [{ ...valid, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ ...valid, taxRatePercent: NaN }]],
    ])('rejects %s', (_label, items) => {
      expect(() => calculateInvoice(items as LineItem[])).toThrow(RangeError);
    });

    it.each<[string, number]>([
      ['discount above 100', 101],
      ['negative discount', -1],
      ['NaN discount', NaN],
    ])('rejects %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([valid], { discountPercent })).toThrow(RangeError);
    });
  });
});
