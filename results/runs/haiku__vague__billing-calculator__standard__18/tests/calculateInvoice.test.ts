import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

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

    it('sums a single untaxed line with no discount', () => {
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

    it('avoids floating-point drift (0.1 * 3 is exactly 30 cents)', () => {
      expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    });

    it('accepts a quantity of zero', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    });
  });

  describe('tax', () => {
    it('rounds 8.25% tax on $10.00 half up: 82.5 cents -> 83', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 83,
        totalCents: 1083,
      });
    });

    it('rounds a half cent up for tax (0.05 at 10% = 0.5 cent -> 1)', () => {
      expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
    });

    it('rounds tax per line, not on the grand total', () => {
      // Each line's tax is 0.5 cent, which rounds to 1 cent per line -> 2 cents total.
      const items: LineItem[] = [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ];
      expect(calculateInvoice(items).taxCents).toBe(2);
    });

    it('applies each line its own tax rate', () => {
      const items: LineItem[] = [
        { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      ];
      const result = calculateInvoice(items);
      expect(result.taxCents).toBe(500 + 1000);
      expect(result.totalCents).toBe(20000 + 1500);
    });

    it('rounds fractional tax correctly: 7.5% of 59.97 -> 449.775 cents -> 450', () => {
      const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 }]);
      expect(result.taxCents).toBe(450);
      expect(result.totalCents).toBe(5997 + 450);
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // 10% of 1000 = 100 off; tax 8.25% of 900 = 74.25 -> 74.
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

    it('rounds a half-cent discount half up (50% of 5 cents = 2.5 -> 3)', () => {
      const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
      expect(result.discountCents).toBe(3);
      expect(result.totalCents).toBe(2);
    });

    it('rounds a non-terminating discount to the cent (33.33% of $100.00)', () => {
      const result = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 33.33 });
      expect(result.discountCents).toBe(3333);
      expect(result.totalCents).toBe(6667);
    });

    it('allows a 0% and a 100% discount', () => {
      expect(calculateInvoice([{ unitPrice: 4, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(400);
      expect(calculateInvoice([{ unitPrice: 4, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
    });
  });

  describe('invalid input', () => {
    const cases: [string, () => unknown][] = [
      ['items is not an array', () => calculateInvoice(null as unknown as LineItem[])],
      ['a line is not an object', () => calculateInvoice([null as unknown as LineItem])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['unit price NaN', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['unit price Infinity', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -0.5 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ];

    it.each(cases)('throws RangeError for %s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
