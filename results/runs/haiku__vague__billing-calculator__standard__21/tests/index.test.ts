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

    it('sums quantity times unit price in exact cents', () => {
      const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(invoice.subtotalCents).toBe(30);
      expect(invoice.totalCents).toBe(30);
    });

    it('avoids floating point drift across many lines', () => {
      // 0.1 + 0.2 would be 0.30000000000000004 in floats.
      const invoice = calculateInvoice([
        { unitPrice: 0.1, quantity: 1 },
        { unitPrice: 0.2, quantity: 1 },
      ]);
      expect(invoice.subtotalCents).toBe(30);
    });

    it('treats a quantity of zero as no charge', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 0, taxRatePercent: 10 }])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('tax', () => {
    it('applies a line tax rate and rounds half up', () => {
      // 3000 cents * 8.25% = 247.5 cents -> 248
      const invoice = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]);
      expect(invoice.subtotalCents).toBe(3000);
      expect(invoice.taxCents).toBe(248);
      expect(invoice.totalCents).toBe(3248);
    });

    it('rounds a tie of exactly half a cent upward', () => {
      // 100 cents * 0.5% = 0.5 cents -> 1
      const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]);
      expect(invoice.taxCents).toBe(1);
    });

    it('rounds below half a cent downward', () => {
      // 100 cents * 8.24% = 8.24 cents -> 8
      const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.24 }]);
      expect(invoice.taxCents).toBe(8);
    });

    it('rounds tax per line, not once on the invoice total', () => {
      // Each line: 5 cents * 10% = 0.5 -> 1 cent. Total tax = 2 cents, not round(1.0) = 1.
      const invoice = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(invoice.taxCents).toBe(2);
      expect(invoice.totalCents).toBe(12);
    });

    it('lets each line use its own tax rate', () => {
      const invoice = calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 10, quantity: 1 },
      ]);
      expect(invoice.taxCents).toBe(100 + 50);
      expect(invoice.totalCents).toBe(3000 + 150);
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // 1000 cents, 10% off -> 900 net, then 10% tax on 900 -> 90
      const invoice = calculateInvoice(
        [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      );
      expect(invoice.subtotalCents).toBe(1000);
      expect(invoice.discountCents).toBe(100);
      expect(invoice.taxCents).toBe(90);
      expect(invoice.totalCents).toBe(990);
    });

    it('rounds the line discount half up', () => {
      // 5 cents * 50% = 2.5 -> 3 discount, 2 cents net
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 50,
      });
      expect(invoice.discountCents).toBe(3);
      expect(invoice.totalCents).toBe(2);
    });

    it('computes totals consistently: total = subtotal - discount + tax', () => {
      const invoice = calculateInvoice(
        [
          { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
          { unitPrice: 4.25, quantity: 2, taxRatePercent: 0 },
        ],
        { discountPercent: 12.5 },
      );
      expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
    });

    it('allows a 0% discount and a 100% discount', () => {
      const items = [{ unitPrice: 12.34, quantity: 2, taxRatePercent: 5 }];
      const none = calculateInvoice(items, { discountPercent: 0 });
      expect(none.discountCents).toBe(0);

      const full = calculateInvoice(items, { discountPercent: 100 });
      expect(full.discountCents).toBe(2468);
      expect(full.taxCents).toBe(0);
      expect(full.totalCents).toBe(0);
    });
  });

  describe('invalid input', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.001, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: Number.NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['non-finite tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
    ])('throws RangeError for %s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['discount below 0', -1],
      ['discount above 100', 100.01],
      ['NaN discount', Number.NaN],
    ])('throws RangeError for %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([], { discountPercent })).toThrow(RangeError);
    });

    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});
