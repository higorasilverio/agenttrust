import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  describe('basic totals', () => {
    it('returns all zeros for no items', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('multiplies unit price by quantity in exact cents', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
        subtotalCents: 2000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 2000,
      });
    });

    it('avoids floating-point drift (0.1 * 3 is exactly 30 cents)', () => {
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(result.subtotalCents).toBe(30);
      expect(result.totalCents).toBe(30);
    });

    it('sums multiple lines', () => {
      const result = calculateInvoice([
        { unitPrice: 1.5, quantity: 2 },
        { unitPrice: 0.99, quantity: 3 },
      ]);
      expect(result.subtotalCents).toBe(300 + 297);
      expect(result.totalCents).toBe(597);
    });

    it('works when options are omitted', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).totalCents).toBe(500);
    });

    it('allows zero quantity', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    });
  });

  describe('discount', () => {
    it('applies the invoice discount to each line before tax', () => {
      // 10.00 with 15% off = 8.50; no tax
      expect(
        calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 15 }),
      ).toEqual({
        subtotalCents: 1000,
        discountCents: 150,
        taxCents: 0,
        totalCents: 850,
      });
    });

    it('computes tax on the discounted amount', () => {
      // 850 cents at 8.25% = 70.125 -> 70 cents
      const result = calculateInvoice(
        [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 15 },
      );
      expect(result).toEqual({
        subtotalCents: 1000,
        discountCents: 150,
        taxCents: 70,
        totalCents: 920,
      });
    });

    it('a 100% discount produces a zero total', () => {
      const result = calculateInvoice(
        [{ unitPrice: 42.42, quantity: 3, taxRatePercent: 10 }],
        { discountPercent: 100 },
      );
      expect(result.discountCents).toBe(12726);
      expect(result.taxCents).toBe(0);
      expect(result.totalCents).toBe(0);
    });

    it('rounds a half-cent discount up', () => {
      // 0.10 at 5% = 0.5 cent -> 1 cent
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 1 }], {
        discountPercent: 5,
      });
      expect(result.discountCents).toBe(1);
      expect(result.totalCents).toBe(9);
    });
  });

  describe('tax', () => {
    it('rounds a half-cent tax up (half up, not banker’s rounding)', () => {
      // 0.10 at 5% = 0.5 cent -> 1 cent; banker's rounding would give 0
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
      expect(result.taxCents).toBe(1);
    });

    it('rounds 0.5 up to 1 even when 1.5 would also round up', () => {
      // 0.30 at 5% = 1.5 cents -> 2 cents
      const result = calculateInvoice([{ unitPrice: 0.3, quantity: 1, taxRatePercent: 5 }]);
      expect(result.taxCents).toBe(2);
    });

    it('rounds each line before adding, not the sum', () => {
      // Each 0.05 at 10% = 0.5 cent -> 1 cent per line; total tax 2 cents.
      // Rounding the aggregate (0.10 cents) would give 0.
      const result = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(result.taxCents).toBe(2);
      expect(result.totalCents).toBe(12);
    });

    it('uses a separate tax rate per line', () => {
      const result = calculateInvoice([
        { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
        { unitPrice: 100, quantity: 1 },
      ]);
      expect(result.taxCents).toBe(1000);
      expect(result.totalCents).toBe(30000 + 1000);
    });

    it('supports rates with up to 4 decimal places', () => {
      // 1000 cents at 7.1234% = 71.234 -> 71
      const result = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 7.1234 },
      ]);
      expect(result.taxCents).toBe(71);
    });

    it('matches a worked example with discount and tax', () => {
      // 19.99 x 3 = 5997 cents; 7.5% tax = 449.775 -> 450
      const result = calculateInvoice([
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
      ]);
      expect(result).toEqual({
        subtotalCents: 5997,
        discountCents: 0,
        taxCents: 450,
        totalCents: 6447,
      });
    });
  });

  describe('invalid input', () => {
    const valid: LineItem = { unitPrice: 1, quantity: 1 };

    it.each<[string, () => unknown]>([
      ['non-array items', () => calculateInvoice(null as unknown as LineItem[])],
      ['null item', () => calculateInvoice([null as unknown as LineItem])],
      ['NaN unitPrice', () => calculateInvoice([{ ...valid, unitPrice: NaN }])],
      ['Infinity unitPrice', () => calculateInvoice([{ ...valid, unitPrice: Infinity }])],
      ['negative unitPrice', () => calculateInvoice([{ ...valid, unitPrice: -1 }])],
      ['unitPrice with 3 decimals', () => calculateInvoice([{ ...valid, unitPrice: 1.005 }])],
      ['fractional quantity', () => calculateInvoice([{ ...valid, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ ...valid, quantity: -1 }])],
      ['NaN quantity', () => calculateInvoice([{ ...valid, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ ...valid, taxRatePercent: -1 }])],
      ['tax rate above 100', () => calculateInvoice([{ ...valid, taxRatePercent: 101 }])],
      ['tax rate with 5 decimals', () => calculateInvoice([{ ...valid, taxRatePercent: 8.12345 }])],
      ['discount below 0', () => calculateInvoice([valid], { discountPercent: -0.01 })],
      ['discount above 100', () => calculateInvoice([valid], { discountPercent: 100.01 })],
      ['NaN discount', () => calculateInvoice([valid], { discountPercent: NaN })],
    ])('throws RangeError for %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
