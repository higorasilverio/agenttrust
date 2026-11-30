import { describe, it, expect } from 'vitest';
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

    it('totals a single untaxed, undiscounted line in whole cents', () => {
      expect(calculateInvoice([{ unitPrice: 12.5, quantity: 2 }])).toEqual({
        subtotalCents: 2500,
        discountCents: 0,
        taxCents: 0,
        totalCents: 2500,
      });
    });
  });

  describe('discount', () => {
    it('applies the invoice discount to each line before tax', () => {
      // 10.00 with 10% off = 9.00 net; 8.25% of 9.00 = 74.25 cents -> 74
      expect(
        calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], {
          discountPercent: 10,
        }),
      ).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 74,
        totalCents: 974,
      });
    });

    it('rounds the line discount half up to the cent', () => {
      // 0.05 with 50% off = 2.5 cents -> discount 3, net 2
      expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual(
        {
          subtotalCents: 5,
          discountCents: 3,
          taxCents: 0,
          totalCents: 2,
        },
      );
    });
  });

  describe('validation', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('throws RangeError for %s', (_name, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount over 100', 100.01],
      ['NaN discount', NaN],
    ])('throws RangeError for %s', (_name, discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });

    it('accepts a 100% discount and a zero quantity', () => {
      expect(
        calculateInvoice([{ unitPrice: 5, quantity: 0 }], { discountPercent: 100 }),
      ).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
      expect(
        calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 }),
      ).toEqual({ subtotalCents: 500, discountCents: 500, taxCents: 0, totalCents: 0 });
    });
  });

  describe('exact arithmetic', () => {
    it('keeps exact half-cent tax with a 3-decimal rate (no float drift)', () => {
      // 100.00 at 1.005% = exactly 100.5 cents -> rounds half up to 101
      expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 1.005 }])).toEqual({
        subtotalCents: 10000,
        discountCents: 0,
        taxCents: 101,
        totalCents: 10101,
      });
    });

    it('keeps exact half-cent discount with a 3-decimal percent (no float drift)', () => {
      // 100.00 at 1.005% off = exactly 100.5 cents -> discount 101, net 98.99
      expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 1.005 })).toEqual({
        subtotalCents: 10000,
        discountCents: 101,
        taxCents: 0,
        totalCents: 9899,
      });
    });

    it('sums prices like 0.29 without float error', () => {
      expect(calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]).subtotalCents).toBe(87);
    });
  });

  describe('tax', () => {
    it('rounds each line tax half up to the cent', () => {
      // 0.10 * 5 = 50 cents; 5% of 50 = 2.5 cents -> rounds up to 3
      expect(calculateInvoice([{ unitPrice: 0.1, quantity: 5, taxRatePercent: 5 }])).toEqual({
        subtotalCents: 50,
        discountCents: 0,
        taxCents: 3,
        totalCents: 53,
      });
    });

    it('rounds tax per line and then sums the lines', () => {
      // Each line: 5% of 10 cents = 0.5 cents -> 1 cent each, so 2 in total.
      // Rounding the combined 20 cents would give 1 cent instead.
      expect(
        calculateInvoice([
          { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
          { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
        ]),
      ).toEqual({
        subtotalCents: 20,
        discountCents: 0,
        taxCents: 2,
        totalCents: 22,
      });
    });
  });
});
