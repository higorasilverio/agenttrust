import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  describe('basic totals', () => {
    it('returns zeros for an empty invoice', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('computes subtotal and tax for a single taxed line', () => {
      // 10.00 * 2 = 20.00; 8.25% of 2000 cents = 165 cents exactly.
      expect(
        calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }]),
      ).toEqual({
        subtotalCents: 2000,
        discountCents: 0,
        taxCents: 165,
        totalCents: 2165,
      });
    });

    it('treats missing taxRatePercent and discountPercent as 0', () => {
      expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }])).toEqual({
        subtotalCents: 450,
        discountCents: 0,
        taxCents: 0,
        totalCents: 450,
      });
    });

    it('sums multiple lines', () => {
      const result = calculateInvoice([
        { unitPrice: 1.5, quantity: 2, taxRatePercent: 10 }, // 300, tax 30
        { unitPrice: 0.25, quantity: 4 }, // 100, tax 0
      ]);
      expect(result).toEqual({
        subtotalCents: 400,
        discountCents: 0,
        taxCents: 30,
        totalCents: 430,
      });
    });

    it('accepts fractional quantities', () => {
      expect(calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]).subtotalCents).toBe(150);
    });
  });

  describe('exactness (no floating-point drift)', () => {
    it('gives exact cents for prices where binary floats drift', () => {
      // 0.1 * 3 is 0.30000000000000004 in floating point.
      expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
      // 1.1 * 3 is 3.3000000000000003 in floating point.
      expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
      // 19.99 * 3 = 59.97
      expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    });
  });

  describe('rounding', () => {
    it('rounds half up on tax (5 cents at 50% = 2.5 cents -> 3 cents)', () => {
      expect(
        calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents,
      ).toBe(3);
    });

    it('rounds half up on the discount', () => {
      // 15 cents * 50% = 7.5 cents -> 8 cents discount; 7 cents remain.
      const result = calculateInvoice(
        [{ unitPrice: 0.15, quantity: 1 }],
        { discountPercent: 50 },
      );
      expect(result.discountCents).toBe(8);
      expect(result.totalCents).toBe(7);
    });

    it('rounds per line, not on the aggregate', () => {
      // Each line's tax is 0.5 cents -> rounds up to 1 cent, so total tax is 2.
      // Rounding the aggregate (0.01 * ... = 1 cent) would give 1.
      const result = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(result.taxCents).toBe(2);
    });
  });

  describe('discounts', () => {
    it('applies the discount to each line before tax', () => {
      // 10.00 with 10% off = 9.00; 10% tax on 9.00 = 0.90.
      expect(
        calculateInvoice(
          [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
          { discountPercent: 10 },
        ),
      ).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 90,
        totalCents: 990,
      });
    });

    it('allows a 0% and a 100% discount', () => {
      const none = calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 0 });
      expect(none.discountCents).toBe(0);
      const all = calculateInvoice(
        [{ unitPrice: 5, quantity: 1, taxRatePercent: 20 }],
        { discountPercent: 100 },
      );
      expect(all.discountCents).toBe(500);
      expect(all.taxCents).toBe(0);
      expect(all.totalCents).toBe(0);
    });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it('rejects a negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects a unit price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects NaN and Infinity', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: Infinity }])).toThrow(RangeError);
    });

    it('rejects a negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
    });

    it('rejects a negative tax rate', () => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      ).toThrow(RangeError);
    });

    it('rejects a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });
  });
});
