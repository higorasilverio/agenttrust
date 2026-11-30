import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  describe('empty input', () => {
    it('returns all zeros when there are no items', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });
  });

  describe('basic calculation', () => {
    it('computes subtotal exactly with no discount or tax', () => {
      const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
      expect(result).toEqual({
        subtotalCents: 5997,
        discountCents: 0,
        taxCents: 0,
        totalCents: 5997,
      });
    });

    it('avoids floating point error (0.1 * 3 is exactly 30 cents)', () => {
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(result.subtotalCents).toBe(30);
      expect(result.totalCents).toBe(30);
    });

    it('applies tax to the subtotal when there is no discount', () => {
      // 3998 * 8.25% = 329.835 -> 330
      const result = calculateInvoice([{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }]);
      expect(result).toEqual({
        subtotalCents: 3998,
        discountCents: 0,
        taxCents: 330,
        totalCents: 4328,
      });
    });

    it('applies discount first, then tax on the discounted amount', () => {
      // subtotal 1000, discount 10% = 100, taxable 900, tax 8% = 72
      const result = calculateInvoice(
        [{ unitPrice: 10, quantity: 1, taxRatePercent: 8 }],
        { discountPercent: 10 },
      );
      expect(result).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 72,
        totalCents: 972,
      });
    });

    it('computes total as subtotal - discount + tax', () => {
      const result = calculateInvoice(
        [
          { unitPrice: 5.5, quantity: 4, taxRatePercent: 6 },
          { unitPrice: 1.25, quantity: 3, taxRatePercent: 0 },
        ],
        { discountPercent: 7.5 },
      );
      expect(result.totalCents).toBe(
        result.subtotalCents - result.discountCents + result.taxCents,
      );
    });
  });

  describe('rounding', () => {
    it('rounds a discount of exactly half a cent up (22.5 -> 23)', () => {
      // 225 cents * 10% = 22.5 -> 23
      const result = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
      expect(result.discountCents).toBe(23);
      expect(result.totalCents).toBe(225 - 23);
    });

    it('rounds a discount below half a cent down (22.4 -> 22)', () => {
      // 224 cents * 10% = 22.4 -> 22
      const result = calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 });
      expect(result.discountCents).toBe(22);
    });

    it('rounds a tax of exactly half a cent up (22.5 -> 23)', () => {
      // 90 cents * 25% = 22.5 -> 23
      const result = calculateInvoice([{ unitPrice: 0.9, quantity: 1, taxRatePercent: 25 }]);
      expect(result.taxCents).toBe(23);
    });

    it('rounds each line separately rather than the sums', () => {
      // Each line: discount 22.5 -> 23. Two lines -> 46, not round(45) = 45.
      const items: LineItem[] = [
        { unitPrice: 2.25, quantity: 1 },
        { unitPrice: 2.25, quantity: 1 },
      ];
      const result = calculateInvoice(items, { discountPercent: 10 });
      expect(result.discountCents).toBe(46);
      expect(result.subtotalCents).toBe(450);
    });

    it('rounds each line tax separately', () => {
      // Each line: tax 22.5 -> 23 each, sum 46.
      const items: LineItem[] = [
        { unitPrice: 0.9, quantity: 1, taxRatePercent: 25 },
        { unitPrice: 0.9, quantity: 1, taxRatePercent: 25 },
      ];
      expect(calculateInvoice(items).taxCents).toBe(46);
    });
  });

  describe('discount bounds', () => {
    it('allows a 100% discount', () => {
      const result = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 5 }], {
        discountPercent: 100,
      });
      expect(result).toEqual({
        subtotalCents: 2000,
        discountCents: 2000,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('defaults discount to 0 when options are omitted', () => {
      const result = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
      expect(result.discountCents).toBe(0);
    });
  });

  describe('input validation', () => {
    it.each([
      ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
      ['zero quantity', [{ unitPrice: 1, quantity: 0 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -2 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['Infinity taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
    ] as [string, LineItem[]][])('throws RangeError for %s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['NaN discount', NaN],
      ['Infinity discount', Infinity],
    ])('throws RangeError for %s', (_label, discountPercent) => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });

  describe('immutability', () => {
    it('does not change the input items or options', () => {
      const items: LineItem[] = [{ unitPrice: 2.25, quantity: 3, taxRatePercent: 8.25 }];
      const options = { discountPercent: 10 };
      const itemsCopy = structuredClone(items);
      const optionsCopy = structuredClone(options);

      calculateInvoice(items, options);

      expect(items).toEqual(itemsCopy);
      expect(options).toEqual(optionsCopy);
    });
  });
});
