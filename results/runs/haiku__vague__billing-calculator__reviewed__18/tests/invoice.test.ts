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

  it('computes an untaxed, undiscounted line exactly', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('applies a fractional tax rate exactly', () => {
    // 2 x 10.00 = 2000 cents; 8.25% of 2000 = 165 cents exactly.
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2165,
    });
  });

  it('rounds tax half up to the cent on each line', () => {
    // 0.10 at 5% = 0.5 cent -> rounds up to 1 cent.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });

  it('rounds per line, not on the total', () => {
    // Each line's tax is 0.5 cent -> 1 cent each, so 2 cents total.
    // Rounding the summed tax (1 cent) would give a different answer.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.subtotalCents).toBe(10);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('applies the discount before tax', () => {
    // 10.00 with 10% off -> 9.00 discounted, then 10% tax on 9.00 = 0.90.
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds the discount half up to the cent', () => {
    // 0.05 with 50% off = 2.5 cents discount -> 3 cents; discounted line is 2 cents.
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 }),
    ).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('accepts fractional discount percentages exactly', () => {
    // 100.00 with 12.5% off = 12.50 discount.
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 }).discountCents,
    ).toBe(1250);
  });

  it('sums multiple lines with different tax rates', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 5, quantity: 2, taxRatePercent: 10 }, // 1000 cents, tax 100
        { unitPrice: 3.33, quantity: 1, taxRatePercent: 0 }, // 333 cents, tax 0
        { unitPrice: 7.5, quantity: 1, taxRatePercent: 20 }, // 750 cents, tax 150
      ],
      { discountPercent: 0 },
    );
    expect(result).toEqual({
      subtotalCents: 2083,
      discountCents: 0,
      taxCents: 250,
      totalCents: 2333,
    });
  });

  it('treats a 100% discount as zero tax and zero total', () => {
    expect(
      calculateInvoice([{ unitPrice: 42.42, quantity: 1, taxRatePercent: 15 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 4242,
      discountCents: 4242,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input', () => {
    const bad: Array<[string, () => unknown]> = [
      ['items not an array', () => calculateInvoice(null as unknown as never[])],
      ['item not an object', () => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])],
      ['infinite tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])],
      ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ];

    it.each(bad)('throws RangeError for %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
