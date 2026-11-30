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

    it('computes a single line with no tax and no discount', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }])).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 1000,
      });
    });

    it('treats a missing tax rate as 0 and a missing discount as 0', () => {
      const invoice = calculateInvoice([{ unitPrice: 2.5, quantity: 4 }], {});
      expect(invoice).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 1000,
      });
    });

    it('is exact for decimal prices that are not exact in binary floats', () => {
      // 0.1 * 3 is 0.30000000000000004 in floating point.
      expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    });

    it('sums multiple lines', () => {
      const invoice = calculateInvoice([
        { unitPrice: 1.25, quantity: 2 },
        { unitPrice: 0.99, quantity: 5 },
      ]);
      expect(invoice.subtotalCents).toBe(250 + 495);
      expect(invoice.totalCents).toBe(745);
    });

    it('accepts a quantity of zero', () => {
      expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('tax', () => {
    it('applies a per-line tax rate with decimals (8.25%)', () => {
      // 5997 cents * 8.25% = 494.7525 -> 495
      const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }]);
      expect(invoice).toEqual({
        subtotalCents: 5997,
        discountCents: 0,
        taxCents: 495,
        totalCents: 6492,
      });
    });

    it('rounds an exact half cent up', () => {
      // 5 cents * 10% = 0.5 -> 1 cent
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
      expect(invoice.taxCents).toBe(1);
      expect(invoice.totalCents).toBe(6);
    });

    it('rounds per line, then adds the lines', () => {
      // Each line: 0.5 cent of tax rounds up to 1 cent -> 2 cents total.
      // Rounding once on the invoice would give 1 cent.
      const invoice = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]);
      expect(invoice.taxCents).toBe(2);
    });

    it('uses a different rate for each line', () => {
      // 10.00 x 2 at 0% = 2000; 3.33 x 3 = 999 cents at 7.5% = 74.925 -> 75
      const invoice = calculateInvoice([
        { unitPrice: 10, quantity: 2, taxRatePercent: 0 },
        { unitPrice: 3.33, quantity: 3, taxRatePercent: 7.5 },
      ]);
      expect(invoice).toEqual({
        subtotalCents: 2999,
        discountCents: 0,
        taxCents: 75,
        totalCents: 3074,
      });
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // Discount first: 10000 - 1000 = 9000; tax 9000 * 8.25% = 742.5 -> 743
      // Tax first would be 825 tax on 10000, which is wrong.
      const invoice = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 10 },
      );
      expect(invoice).toEqual({
        subtotalCents: 10000,
        discountCents: 1000,
        taxCents: 743,
        totalCents: 9743,
      });
    });

    it('rounds a half-cent discount up', () => {
      // 5 cents * 10% = 0.5 -> 1 cent discount, net 4 cents
      const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 10,
      });
      expect(invoice).toEqual({
        subtotalCents: 5,
        discountCents: 1,
        taxCents: 0,
        totalCents: 4,
      });
    });

    it('accepts a discount of 0 and 100', () => {
      const items = [{ unitPrice: 4.2, quantity: 2, taxRatePercent: 5 }];
      expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(
        calculateInvoice(items).totalCents,
      );
      expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
        subtotalCents: 840,
        discountCents: 840,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('accepts a discount with decimals (12.5%)', () => {
      // 800 * 12.5% = 100
      const invoice = calculateInvoice([{ unitPrice: 8, quantity: 1 }], { discountPercent: 12.5 });
      expect(invoice.discountCents).toBe(100);
      expect(invoice.totalCents).toBe(700);
    });
  });

  describe('invalid input', () => {
    const valid = { unitPrice: 1, quantity: 1 };

    it.each([
      ['items is not an array', () => calculateInvoice({} as never)],
      ['item is null', () => calculateInvoice([null as never])],
      ['unitPrice is negative', () => calculateInvoice([{ ...valid, unitPrice: -1 }])],
      ['unitPrice is NaN', () => calculateInvoice([{ ...valid, unitPrice: NaN }])],
      ['unitPrice is Infinity', () => calculateInvoice([{ ...valid, unitPrice: Infinity }])],
      ['unitPrice has 3 decimals', () => calculateInvoice([{ ...valid, unitPrice: 1.005 }])],
      ['quantity is fractional', () => calculateInvoice([{ ...valid, quantity: 1.5 }])],
      ['quantity is negative', () => calculateInvoice([{ ...valid, quantity: -1 }])],
      ['quantity is NaN', () => calculateInvoice([{ ...valid, quantity: NaN }])],
      ['taxRatePercent is negative', () => calculateInvoice([{ ...valid, taxRatePercent: -1 }])],
      ['taxRatePercent has 3 decimals', () => calculateInvoice([{ ...valid, taxRatePercent: 8.125 }])],
      ['discountPercent is negative', () => calculateInvoice([valid], { discountPercent: -1 })],
      ['discountPercent is over 100', () => calculateInvoice([valid], { discountPercent: 100.01 })],
      ['discountPercent is NaN', () => calculateInvoice([valid], { discountPercent: NaN })],
      ['discountPercent has 3 decimals', () => calculateInvoice([valid], { discountPercent: 1.001 })],
    ])('throws RangeError when %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
