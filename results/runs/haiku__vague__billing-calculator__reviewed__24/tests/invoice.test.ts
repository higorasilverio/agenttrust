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

    it('sums unit price times quantity exactly in cents', () => {
      const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
      expect(result).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
    });

    it('avoids floating point drift (0.1 x 3 is exactly 30 cents)', () => {
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(result.subtotalCents).toBe(30);
      expect(result.totalCents).toBe(30);
    });

    it('uses default options when none are given', () => {
      const withDefaults = calculateInvoice([{ unitPrice: 5, quantity: 2 }]);
      const explicit = calculateInvoice([{ unitPrice: 5, quantity: 2 }], {});
      expect(withDefaults).toEqual(explicit);
      expect(withDefaults.totalCents).toBe(1000);
    });

    it('treats quantity 0 as a zero line', () => {
      expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0 }]).totalCents).toBe(0);
    });
  });

  describe('tax', () => {
    it('rounds line tax half up (8.25% of $10.00 is 82.5 cents -> 83)', () => {
      const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(result).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 83, totalCents: 1083 });
    });

    it('rounds half up on a tie for a small line (8.25% of $0.10 is 0.825 cents -> 1)', () => {
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]);
      expect(result.taxCents).toBe(1);
    });

    it('rounds exact half-cent ties upward (10% of 5 cents -> 1 cent)', () => {
      const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
      expect(result.taxCents).toBe(1);
      expect(result.totalCents).toBe(6);
    });

    it('rounds each line before adding, not the total', () => {
      // Each line's tax is 0.5 cents, which rounds up to 1 cent per line -> 2 cents.
      const result = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(result.taxCents).toBe(2);
    });

    it('applies a different rate to each line', () => {
      const result = calculateInvoice([
        { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 50, quantity: 2, taxRatePercent: 20 },
      ]);
      // 5% of 10000 = 500; 20% of 10000 = 2000.
      expect(result.subtotalCents).toBe(20000);
      expect(result.taxCents).toBe(2500);
      expect(result.totalCents).toBe(22500);
    });

    it('defaults tax rate to 0 when omitted', () => {
      expect(calculateInvoice([{ unitPrice: 12.34, quantity: 1 }]).taxCents).toBe(0);
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // Discount 10% of 10000 = 1000 -> 9000; tax 10% of 9000 = 900.
      const result = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      );
      expect(result).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
    });

    it('rounds the line discount half up', () => {
      // 10% of 5 cents = 0.5 cents -> 1 cent discount; discounted = 4 cents.
      const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
      expect(result.discountCents).toBe(1);
      expect(result.totalCents).toBe(4);
    });

    it('supports fractional discount percentages exactly', () => {
      // 12.5% of 8000 cents = 1000 cents exactly.
      const result = calculateInvoice([{ unitPrice: 80, quantity: 1 }], { discountPercent: 12.5 });
      expect(result.discountCents).toBe(1000);
      expect(result.totalCents).toBe(7000);
    });

    it('accepts 0 and 100 as bounds', () => {
      const none = calculateInvoice([{ unitPrice: 42, quantity: 1 }], { discountPercent: 0 });
      expect(none.totalCents).toBe(4200);
      const all = calculateInvoice([{ unitPrice: 42, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
      expect(all).toEqual({ subtotalCents: 4200, discountCents: 4200, taxCents: 0, totalCents: 0 });
    });
  });

  describe('validation', () => {
    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it('throws RangeError for a negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a fractional quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    });

    it('throws RangeError for a unit price with more than 2 decimals', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative or non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });
  });
});
