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

    it('sums unit price times quantity with no tax or discount', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
        subtotalCents: 3000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 3000,
      });
    });

    it('handles fractional dollar prices exactly', () => {
      // 0.1 + 0.2 in floating point is not exact; cents must be.
      const invoice = calculateInvoice([
        { unitPrice: 0.1, quantity: 1 },
        { unitPrice: 0.2, quantity: 1 },
      ]);
      expect(invoice.subtotalCents).toBe(30);
      expect(invoice.totalCents).toBe(30);
    });
  });

  describe('tax', () => {
    it('rounds half up on tax (8.25% of $10.00 = 82.5 cents -> 83)', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 83,
        totalCents: 1083,
      });
    });

    it('rounds half up on a tax amount of exactly .5 cents', () => {
      // 10% of 5 cents = 0.5 cents -> 1 cent
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
      expect(invoice.taxCents).toBe(1);
      expect(invoice.totalCents).toBe(6);
    });

    it('rounds tax per line, not on the invoice total', () => {
      // Each line: 10% of 5 cents = 0.5 -> 1 cent, so two lines give 2 cents.
      // Invoice-level rounding of 10 cents * 10% = 1 cent would differ.
      const invoice = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(invoice.taxCents).toBe(2);
      expect(invoice.totalCents).toBe(12);
    });

    it('applies each line its own tax rate', () => {
      const invoice = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
      ]);
      expect(invoice.taxCents).toBe(200);
      expect(invoice.totalCents).toBe(2200);
    });

    it('treats a missing tax rate as 0', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }]).taxCents).toBe(0);
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // 10% off $10.00 = $9.00, then 10% tax on $9.00 = 90 cents.
      expect(
        calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
          discountPercent: 10,
        }),
      ).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 90,
        totalCents: 990,
      });
    });

    it('rounds the discount half up per line', () => {
      // 10% of 5 cents = 0.5 -> 1 cent discount, leaving 4 cents.
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 10,
      });
      expect(invoice.discountCents).toBe(1);
      expect(invoice.totalCents).toBe(4);
    });

    it('rounds the discount on each line before summing', () => {
      // Each line discount: 10% of 5 cents -> 1 cent; total discount 2 cents.
      const invoice = calculateInvoice(
        [
          { unitPrice: 0.05, quantity: 1 },
          { unitPrice: 0.05, quantity: 1 },
        ],
        { discountPercent: 10 },
      );
      expect(invoice.discountCents).toBe(2);
      expect(invoice.totalCents).toBe(8);
    });

    it('supports fractional discount percentages', () => {
      // 33.33% of $1.00 = 33.33 cents -> 33 cents discount.
      const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }], {
        discountPercent: 33.33,
      });
      expect(invoice.discountCents).toBe(33);
      expect(invoice.totalCents).toBe(67);
    });

    it('allows a 0% and a 100% discount', () => {
      const items = [{ unitPrice: 7.5, quantity: 2, taxRatePercent: 5 }];
      expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
      const full = calculateInvoice(items, { discountPercent: 100 });
      expect(full.discountCents).toBe(1500);
      expect(full.taxCents).toBe(0);
      expect(full.totalCents).toBe(0);
    });
  });

  describe('invalid input', () => {
    it('throws RangeError for a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it.each([
      ['negative unit price', { unitPrice: -1, quantity: 1 }],
      ['unit price with 3 decimals', { unitPrice: 1.001, quantity: 1 }],
      ['NaN unit price', { unitPrice: NaN, quantity: 1 }],
      ['Infinity unit price', { unitPrice: Infinity, quantity: 1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['infinite tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: Infinity }],
    ])('throws RangeError for %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([-1, 100.01, NaN, Infinity])('throws RangeError for discountPercent %s', (d) => {
      expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
    });
  });
});
