import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns all zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal and tax with no discount or tax by default', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 2 }])).toEqual({
      subtotalCents: 900,
      discountCents: 0,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('rounds tax half up to the cent', () => {
    // 3 x $1.00 at 8.25% = 24.75 cents -> 25 cents
    expect(
      calculateInvoice([{ unitPrice: 1, quantity: 3, taxRatePercent: 8.25 }]),
    ).toEqual({
      subtotalCents: 300,
      discountCents: 0,
      taxCents: 25,
      totalCents: 325,
    });
  });

  it('rounds an exact half cent up', () => {
    // 5 cents at 10% = 0.5 cents -> 1 cent
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents,
    ).toBe(1);
  });

  it('rounds each line before adding lines', () => {
    // Each line: 0.5 cents tax -> rounds to 1 cent; three lines = 3 cents.
    // Rounding the combined 1.5 cents would give 2 cents instead.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(3);
    expect(result.totalCents).toBe(15 + 3);
  });

  it('applies the discount to each line before tax', () => {
    // $100 with 10% discount -> $90 net, then 10% tax on $90 = $9
    expect(
      calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      ),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds the discount half up per line', () => {
    // 99 cents at 10% = 9.9 cents -> 10 cents discount
    expect(
      calculateInvoice([{ unitPrice: 0.99, quantity: 1 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 99,
      discountCents: 10,
      taxCents: 0,
      totalCents: 89,
    });
  });

  it('applies different tax rates per line', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(50);
    expect(result.totalCents).toBe(2050);
  });

  it('accepts a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 20, quantity: 2, taxRatePercent: 10 }], {
        discountPercent: 100,
      }),
    ).toEqual({
      subtotalCents: 4000,
      discountCents: 4000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('handles fractional tax rates with two decimals exactly', () => {
    // 1234 cents at 8.25% = 101.805 -> 102 cents
    expect(
      calculateInvoice([{ unitPrice: 12.34, quantity: 1, taxRatePercent: 8.25 }]).taxCents,
    ).toBe(102);
  });

  describe('input validation', () => {
    it('throws RangeError for a unit price with more than 2 decimals', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-integer quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a tax rate outside 0 to 100', () => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      ).toThrow(RangeError);
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 100.01 }]),
      ).toThrow(RangeError);
    });

    it('throws RangeError for a tax rate with more than 2 decimals', () => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }]),
      ).toThrow(RangeError);
    });

    it('throws RangeError for a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -5 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
    });

    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});
