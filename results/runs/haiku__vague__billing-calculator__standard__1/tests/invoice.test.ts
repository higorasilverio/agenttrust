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

    it('sums line subtotals with no tax or discount by default', () => {
      const items: LineItem[] = [
        { unitPrice: 1.1, quantity: 3 },
        { unitPrice: 2.5, quantity: 2 },
      ];
      expect(calculateInvoice(items)).toEqual({
        subtotalCents: 330 + 500,
        discountCents: 0,
        taxCents: 0,
        totalCents: 830,
      });
    });

    it('is exact for decimal prices that are inexact in binary floats', () => {
      // 0.1 * 3 in floating point is 0.30000000000000004
      const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(result.subtotalCents).toBe(30);
      expect(result.totalCents).toBe(30);
    });

    it('handles a large quantity exactly', () => {
      const result = calculateInvoice([{ unitPrice: 0.01, quantity: 1_000_000_000 }]);
      // $10,000,000.00 = 1,000,000,000 cents
      expect(result.subtotalCents).toBe(1_000_000_000);
      expect(result.totalCents).toBe(1_000_000_000);
    });
  });

  describe('tax', () => {
    it('applies a per-line tax rate', () => {
      // 10.00 at 8.25% = 82.5 cents -> rounds half up to 83
      const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(result).toEqual({
        subtotalCents: 1000,
        discountCents: 0,
        taxCents: 83,
        totalCents: 1083,
      });
    });

    it('rounds half up on a half-cent tax', () => {
      // 0.05 at 10% = 0.5 cents -> 1 cent
      const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
      expect(result.taxCents).toBe(1);
      expect(result.totalCents).toBe(6);
    });

    it('rounds each line before summing taxes', () => {
      // Each line: 0.05 at 10% = 0.5c -> 1c, so two lines give 2c.
      // Summing first would give 0.10 at 10% = 1c, which is wrong.
      const items: LineItem[] = [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ];
      const result = calculateInvoice(items);
      expect(result.taxCents).toBe(2);
      expect(result.totalCents).toBe(12);
    });

    it('uses a different tax rate per line', () => {
      const items: LineItem[] = [
        { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      ];
      const result = calculateInvoice(items);
      expect(result.taxCents).toBe(50);
      expect(result.totalCents).toBe(2050);
    });
  });

  describe('discount', () => {
    it('applies the discount to each line before tax', () => {
      // 100.00, 10% off -> 90.00 net; 8.25% tax on 9000c = 742.5c -> 743c
      const result = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 10 },
      );
      expect(result).toEqual({
        subtotalCents: 10000,
        discountCents: 1000,
        taxCents: 743,
        totalCents: 9743,
      });
    });

    it('rounds the line discount half up', () => {
      // 0.05 at 50% off = 2.5c -> 3c discount, leaving 2c net
      const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
        discountPercent: 50,
      });
      expect(result.discountCents).toBe(3);
      expect(result.totalCents).toBe(2);
    });

    it('allows a 0% and a 100% discount', () => {
      const items: LineItem[] = [{ unitPrice: 7.5, quantity: 2, taxRatePercent: 10 }];
      expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);

      const full = calculateInvoice(items, { discountPercent: 100 });
      expect(full.discountCents).toBe(1500);
      expect(full.taxCents).toBe(0);
      expect(full.totalCents).toBe(0);
    });
  });

  describe('invalid input', () => {
    const bad = (items: unknown, options?: unknown) =>
      () => calculateInvoice(items as LineItem[], options as never);

    it('rejects non-array items', () => {
      expect(bad('nope')).toThrow(RangeError);
      expect(bad(null)).toThrow(RangeError);
    });

    it.each([
      ['negative price', { unitPrice: -1, quantity: 1 }],
      ['NaN price', { unitPrice: Number.NaN, quantity: 1 }],
      ['Infinite price', { unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }],
      ['price with 3 decimals', { unitPrice: 1.005, quantity: 1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['NaN quantity', { unitPrice: 1, quantity: Number.NaN }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }],
    ])('rejects a line with %s', (_name, item) => {
      expect(bad([item])).toThrow(RangeError);
    });

    it.each([-1, 100.01, 101, Number.NaN])('rejects discountPercent %s', (discountPercent) => {
      expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
    });

    it('rejects a result too large to represent exactly', () => {
      expect(bad([{ unitPrice: 1e15, quantity: 1e6 }])).toThrow(RangeError);
    });
  });
});
