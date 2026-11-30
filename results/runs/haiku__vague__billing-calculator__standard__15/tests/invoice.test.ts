import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  describe('basic totals', () => {
    it('sums line subtotals in cents with no tax or discount', () => {
      expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
        subtotalCents: 5997,
        discountCents: 0,
        taxCents: 0,
        totalCents: 5997,
      });
    });

    it('returns zeros for an empty item list', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('uses default options when none are given', () => {
      const withDefaults = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
      const explicit = calculateInvoice([{ unitPrice: 1, quantity: 1 }], {});
      expect(withDefaults).toEqual(explicit);
      expect(withDefaults.totalCents).toBe(100);
    });

    it('is exact for decimal prices that are inexact in binary floats', () => {
      // 0.1 + 0.1 + 0.1 is 0.30000000000000004 in floats.
      const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(invoice.subtotalCents).toBe(30);
      expect(invoice.totalCents).toBe(30);
    });
  });

  describe('tax', () => {
    it('applies a fractional tax rate exactly', () => {
      // 10.00 at 8.25% = 82.5 cents -> rounds half up to 83.
      const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(invoice.taxCents).toBe(83);
      expect(invoice.totalCents).toBe(1083);
    });

    it('rounds half up on each line', () => {
      // 5 cents at 50% = 2.5 cents -> 3.
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
      expect(invoice.taxCents).toBe(3);
    });

    it('rounds per line and then sums, not on the total', () => {
      // Each line: 5 cents at 50% = 2.5 -> 3, so two lines = 6.
      // Rounding the combined 10 cents at 50% would give 5.
      const invoice = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      ]);
      expect(invoice.taxCents).toBe(6);
      expect(invoice.totalCents).toBe(16);
    });

    it('lets each line have its own tax rate', () => {
      const invoice = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      ]);
      expect(invoice.taxCents).toBe(100);
      expect(invoice.totalCents).toBe(2100);
    });
  });

  describe('discount', () => {
    it('rounds the line discount half up', () => {
      // 5 cents at 10% = 0.5 cents -> 1 cent discount, 4 cents net.
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 10,
      });
      expect(invoice.discountCents).toBe(1);
      expect(invoice.totalCents).toBe(4);
    });

    it('applies the discount before tax', () => {
      // 10.00 less 10% = 9.00, then 10% tax on 9.00 = 0.90.
      const invoice = calculateInvoice(
        [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      );
      expect(invoice).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 90,
        totalCents: 990,
      });
    });

    it('accepts 0 and 100 as bounds', () => {
      const full = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], {
        discountPercent: 100,
      });
      expect(full).toEqual({
        subtotalCents: 1000,
        discountCents: 1000,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('invalid input', () => {
    const cases: Array<[string, unknown]> = [
      ['items is not an array', null],
      ['item is null', [null]],
      ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unitPrice with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['tax rate over 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
    ];

    it.each(cases)('throws RangeError for %s', (_name, items) => {
      expect(() => calculateInvoice(items as never)).toThrow(RangeError);
    });

    it.each([-1, 101, NaN, Infinity])('throws RangeError for discountPercent %s', (discountPercent) => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });
});
