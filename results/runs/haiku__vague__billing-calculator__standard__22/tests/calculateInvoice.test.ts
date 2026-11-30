import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  describe('basic totals', () => {
    it('returns all zeros for an empty invoice', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('sums a single line without discount or tax', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }])).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 1000,
      });
    });

    it('multiplies unit price by quantity exactly', () => {
      const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
      expect(result.subtotalCents).toBe(5997);
      expect(result.totalCents).toBe(5997);
    });

    it('avoids binary floating-point drift (0.1 * 3 is exactly 30 cents)', () => {
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(result.subtotalCents).toBe(30);
      expect(result.totalCents).toBe(30);
    });

    it('treats zero quantity as a zero line', () => {
      expect(calculateInvoice([{ unitPrice: 50, quantity: 0, taxRatePercent: 10 }])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('rounding', () => {
    it('rounds exact half cents up on tax (8.25% of $10.00 = 82.5 cents -> 83)', () => {
      const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(result.taxCents).toBe(83);
      expect(result.totalCents).toBe(1083);
    });

    it('rounds exact half cents up on discount (50% of 5 cents = 2.5 -> 3)', () => {
      const result = calculateInvoice(
        [{ unitPrice: 0.05, quantity: 1 }],
        { discountPercent: 50 },
      );
      expect(result.discountCents).toBe(3);
      expect(result.totalCents).toBe(2);
    });

    it('rounds each line separately before adding lines', () => {
      // Each line: 10 cents * 5% = 0.5 cents -> rounds up to 1 cent per line.
      // Two lines -> 2 cents. Rounding the combined amount would give 1 cent.
      const result = calculateInvoice([
        { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      ]);
      expect(result.subtotalCents).toBe(20);
      expect(result.taxCents).toBe(2);
      expect(result.totalCents).toBe(22);
    });

    it('handles fractional tax percentages exactly (8.125% of $10.00 = 81.25 -> 81)', () => {
      const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.125 }]);
      expect(result.taxCents).toBe(81);
    });

    it('rounds up at exactly .5 with fractional rates (8.125% of $16.00 = 130 exactly)', () => {
      const result = calculateInvoice([{ unitPrice: 16, quantity: 1, taxRatePercent: 8.125 }]);
      expect(result.taxCents).toBe(130);
    });
  });

  describe('discount and tax ordering', () => {
    it('applies the discount before tax', () => {
      // $100 with 10% off -> $90 net; 10% tax on $90 -> $9.
      const result = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      );
      expect(result).toEqual({
        subtotalCents: 10000,
        discountCents: 1000,
        taxCents: 900,
        totalCents: 9900,
      });
    });

    it('applies the same discount to every line', () => {
      const result = calculateInvoice(
        [
          { unitPrice: 10, quantity: 1 },
          { unitPrice: 20, quantity: 2 },
        ],
        { discountPercent: 25 },
      );
      // Lines: 1000 -> discount 250; 4000 -> discount 1000.
      expect(result.discountCents).toBe(1250);
      expect(result.subtotalCents).toBe(5000);
      expect(result.totalCents).toBe(3750);
    });

    it('uses a per-line tax rate', () => {
      const result = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      ]);
      expect(result.taxCents).toBe(100);
      expect(result.totalCents).toBe(2100);
    });

    it('defaults discount and tax to zero when omitted', () => {
      const result = calculateInvoice([{ unitPrice: 5, quantity: 2 }], {});
      expect(result).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 1000,
      });
    });

    it('accepts a 100% discount', () => {
      const result = calculateInvoice([{ unitPrice: 42, quantity: 1, taxRatePercent: 7 }], {
        discountPercent: 100,
      });
      expect(result).toEqual({
        subtotalCents: 4200,
        discountCents: 4200,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('invalid input', () => {
    it('throws RangeError for a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it.each([
      ['negative unit price', { unitPrice: -1, quantity: 1 }],
      ['NaN unit price', { unitPrice: NaN, quantity: 1 }],
      ['Infinity unit price', { unitPrice: Infinity, quantity: 1 }],
      ['unit price with 3 decimals', { unitPrice: 1.005, quantity: 1 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['NaN quantity', { unitPrice: 1, quantity: NaN }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ])('throws RangeError for %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['NaN discount', NaN],
    ])('throws RangeError for %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([], { discountPercent })).toThrow(RangeError);
    });
  });
});
