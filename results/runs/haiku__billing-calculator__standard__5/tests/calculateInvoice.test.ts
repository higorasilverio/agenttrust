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

    it('computes subtotal from unit price in cents times quantity', () => {
      expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
        subtotalCents: 5997,
        discountCents: 0,
        taxCents: 0,
        totalCents: 5997,
      });
    });

    it('sums multiple lines', () => {
      const items: LineItem[] = [
        { unitPrice: 10, quantity: 2 },
        { unitPrice: 0.5, quantity: 3 },
      ];
      expect(calculateInvoice(items)).toEqual({
        subtotalCents: 2150,
        discountCents: 0,
        taxCents: 0,
        totalCents: 2150,
      });
    });
  });

  describe('exact arithmetic (no floating point errors)', () => {
    it('handles 0.1 * 3 exactly as 30 cents', () => {
      expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    });

    it('handles prices whose float representation is slightly below the cent value', () => {
      // 1.15 * 100 === 114.99999999999999 in IEEE 754
      expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    });

    it('handles large quantities without precision loss', () => {
      // $0.01 * 1,000,000 = $10,000.00 = 1,000,000 cents
      expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1_000_000 }]).subtotalCents).toBe(
        1_000_000,
      );
    });
  });

  describe('discount', () => {
    it('applies a percentage discount to the line subtotal', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 })).toEqual({
        subtotalCents: 1000,
        discountCents: 100,
        taxCents: 0,
        totalCents: 900,
      });
    });

    it('rounds 22.5 cents half up to 23', () => {
      // subtotal 45 cents, 50% discount => 22.5 => 23
      expect(calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 })).toEqual({
        subtotalCents: 45,
        discountCents: 23,
        taxCents: 0,
        totalCents: 22,
      });
    });

    it('rounds 22.4 cents down to 22', () => {
      // subtotal 224 cents, 10% discount => 22.4 => 22
      expect(calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 })).toEqual({
        subtotalCents: 224,
        discountCents: 22,
        taxCents: 0,
        totalCents: 202,
      });
    });

    it('accepts 2-decimal percentages', () => {
      // 1000 cents * 12.34% = 123.4 => 123
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.34 }).discountCents).toBe(
        123,
      );
    });

    it('allows a 100% discount', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 })).toEqual({
        subtotalCents: 1000,
        discountCents: 1000,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('rounds discount per line, not on the sum', () => {
      // two lines of 45 cents each, 50% => 23 + 23 = 46 (not round(45) = 23 + ...)
      const items: LineItem[] = [
        { unitPrice: 0.45, quantity: 1 },
        { unitPrice: 0.45, quantity: 1 },
      ];
      expect(calculateInvoice(items, { discountPercent: 50 })).toEqual({
        subtotalCents: 90,
        discountCents: 46,
        taxCents: 0,
        totalCents: 44,
      });
    });
  });

  describe('tax', () => {
    it('rounds tax of 82.5 cents half up to 83', () => {
      // 1000 cents * 8.25% = 82.5 => 83
      expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 83,
        totalCents: 1083,
      });
    });

    it('calculates tax on the discounted line amount', () => {
      // taxable = 900 cents, 900 * 8.25% = 74.25 => 74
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

    it('rounds tax per line, not on the sum', () => {
      // each line: 45 cents * 50% discount => 23 discount, taxable 22, tax 22 * 10% = 2.2 => 2
      const items: LineItem[] = [
        { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
      ];
      expect(calculateInvoice(items, { discountPercent: 50 })).toEqual({
        subtotalCents: 90,
        discountCents: 46,
        taxCents: 4,
        totalCents: 48,
      });
    });

    it('defaults tax rate to 0', () => {
      expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).taxCents).toBe(0);
    });
  });

  describe('total', () => {
    it('equals subtotal - discount + tax', () => {
      const result = calculateInvoice(
        [
          { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
          { unitPrice: 4.5, quantity: 3, taxRatePercent: 5 },
        ],
        { discountPercent: 15 },
      );
      expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
    });
  });

  describe('input validation', () => {
    it.each([
      ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
      ['zero quantity', [{ unitPrice: 1, quantity: 0 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['Infinity taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
    ] as [string, LineItem[]][])('throws RangeError for %s', (_name, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discountPercent', -1],
      ['discountPercent above 100', 100.01],
      ['NaN discountPercent', NaN],
      ['Infinity discountPercent', Infinity],
    ])('throws RangeError for %s', (_name, discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });
  });

  describe('immutability', () => {
    it('does not modify the input items or options', () => {
      const items: LineItem[] = [{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }];
      const options = { discountPercent: 10 };
      const itemsCopy = structuredClone(items);
      const optionsCopy = structuredClone(options);

      calculateInvoice(items, options);

      expect(items).toEqual(itemsCopy);
      expect(options).toEqual(optionsCopy);
    });
  });
});
