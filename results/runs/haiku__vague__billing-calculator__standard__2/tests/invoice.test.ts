import { describe, expect, it } from 'vitest';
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

    it('multiplies unit price by quantity without tax or discount', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
        subtotalCents: 2000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 2000,
      });
    });

    it('is exact for classic float traps', () => {
      // 0.1 * 3 is 0.30000000000000004 in floating point.
      const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(invoice.subtotalCents).toBe(30);
      expect(invoice.totalCents).toBe(30);
    });

    it('sums multiple lines', () => {
      const invoice = calculateInvoice([
        { unitPrice: 1.99, quantity: 3 },
        { unitPrice: 0.01, quantity: 1 },
      ]);
      expect(invoice.subtotalCents).toBe(597 + 1);
      expect(invoice.totalCents).toBe(598);
    });
  });

  describe('tax rounding', () => {
    it('rounds a half cent up', () => {
      // 5 cents * 10% = 0.5 cents -> 1 cent
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
      expect(invoice.taxCents).toBe(1);
      expect(invoice.totalCents).toBe(6);
    });

    it('rounds a non-half value down when below .5', () => {
      // 1 cent * 10% = 0.1 cents -> 0
      const invoice = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 10 }]);
      expect(invoice.taxCents).toBe(0);
    });

    it('handles fractional tax rates exactly', () => {
      // 1000 cents * 8.25% = 82.5 cents -> 83
      const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(invoice.taxCents).toBe(83);
      expect(invoice.totalCents).toBe(1083);
    });

    it('rounds per line, not on the invoice total', () => {
      // Each line: 5 cents * 10% = 0.5 -> 1 cent. Summed: 2 cents.
      // Rounding the combined 10 cents * 10% = 1 cent would give 1.
      const invoice = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(invoice.taxCents).toBe(2);
    });

    it('applies a different tax rate to each line', () => {
      const invoice = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(invoice.taxCents).toBe(50 + 200);
      expect(invoice.totalCents).toBe(1000 + 2000 + 250);
    });

    it('treats a missing tax rate as zero', () => {
      const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
      expect(invoice.taxCents).toBe(0);
    });
  });

  describe('discount', () => {
    it('applies the discount before tax', () => {
      // 100.00 - 10% = 90.00; tax 8.25% of 90.00 = 7.425 -> 7.43
      const invoice = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 10 },
      );
      expect(invoice.subtotalCents).toBe(10000);
      expect(invoice.discountCents).toBe(1000);
      expect(invoice.taxCents).toBe(743);
      expect(invoice.totalCents).toBe(9000 + 743);
    });

    it('rounds the discount half up per line', () => {
      // 5 cents * 10% = 0.5 -> 1 cent discount; discounted line is 4 cents
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 10,
      });
      expect(invoice.discountCents).toBe(1);
      expect(invoice.totalCents).toBe(4);
    });

    it('a 100% discount leaves no tax and no total', () => {
      const invoice = calculateInvoice(
        [{ unitPrice: 42.5, quantity: 2, taxRatePercent: 20 }],
        { discountPercent: 100 },
      );
      expect(invoice).toEqual({
        subtotalCents: 8500,
        discountCents: 8500,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('treats a missing discount as zero', () => {
      const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1 }], {});
      expect(invoice.discountCents).toBe(0);
    });

    it('accepts the boundary values 0 and 100', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
    });
  });

  describe('input validation', () => {
    it('throws RangeError when items is not an array', () => {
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
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });
});
