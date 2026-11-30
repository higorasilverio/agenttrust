import { describe, expect, it } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  it('returns all zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes a simple line without discount or tax', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('avoids floating point errors (0.1 + 0.2 style cases)', () => {
    // 0.10 * 3 is 0.30000000000000004 in floating point
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    // 1.15 * 100 is 114.99999999999999 in floating point
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });

  it('applies a discount and rounds half up', () => {
    // 45 cents * 50% = 22.5 -> 23
    const result = calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(23);
    expect(result.totalCents).toBe(22);
  });

  it('rounds the discount down when below half a cent', () => {
    // 43 cents * 10% = 4.3 -> 4; 45 cents * 10% = 4.5 -> 5
    expect(calculateInvoice([{ unitPrice: 0.43, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(4);
    expect(calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(5);
  });

  it('applies tax on the discounted amount with half-up rounding', () => {
    // subtotal 1000, discount 10% = 100, taxable 900, tax 8.25% = 74.25 -> 74
    const result = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 74,
      totalCents: 974,
    });
  });

  it('rounds tax of exactly half a cent up', () => {
    // 50 cents * 1% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
    // 45 cents * 10% = 4.5 -> 5
    expect(calculateInvoice([{ unitPrice: 0.45, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(5);
  });

  it('rounds per line, not on the totals', () => {
    // Two lines of 0.45 each, tax 10%: each line 4.5 -> 5, sum 10 (not round(9) = 9)
    const items: LineItem[] = [
      { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
    ];
    const result = calculateInvoice(items);
    expect(result).toEqual({
      subtotalCents: 90,
      discountCents: 0,
      taxCents: 10,
      totalCents: 100,
    });
  });

  it('sums several lines and computes total = subtotal - discount + tax', () => {
    const items: LineItem[] = [
      { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
      { unitPrice: 5.5, quantity: 4, taxRatePercent: 0 },
      { unitPrice: 0.01, quantity: 1 },
    ];
    const result = calculateInvoice(items, { discountPercent: 15 });
    // line1: subtotal 3998, discount 599.7 -> 600, taxable 3398, tax 280.335 -> 280
    // line2: subtotal 2200, discount 330, taxable 1870, tax 0
    // line3: subtotal 1, discount 0.15 -> 0, tax 0
    expect(result).toEqual({
      subtotalCents: 6199,
      discountCents: 930,
      taxCents: 280,
      totalCents: 6199 - 930 + 280,
    });
  });

  it('handles a large quantity exactly', () => {
    const result = calculateInvoice([{ unitPrice: 0.01, quantity: 1_000_000_000 }]);
    // 1 cent * 1,000,000,000 = 1,000,000,000 cents
    expect(result.subtotalCents).toBe(1_000_000_000);
  });

  it('does not modify the input', () => {
    const items: LineItem[] = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }];
    const copy = structuredClone(items);
    const options = { discountPercent: 10 };
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(copy);
    expect(options).toEqual(optionsCopy);
  });

  describe('validation', () => {
    it('rejects a negative unitPrice', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it.each([Infinity, -Infinity, NaN])('rejects a non-finite unitPrice (%s)', (unitPrice) => {
      expect(() => calculateInvoice([{ unitPrice, quantity: 1 }])).toThrow(RangeError);
    });

    it.each([0, -1, 1.5, NaN, Infinity])('rejects an invalid quantity (%s)', (quantity) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity }])).toThrow(RangeError);
    });

    it('rejects a negative taxRatePercent', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    });

    it.each([Infinity, NaN])('rejects a non-finite taxRatePercent (%s)', (taxRatePercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent }])).toThrow(RangeError);
    });

    it.each([-0.01, 100.01, Infinity, -Infinity, NaN])(
      'rejects an invalid discountPercent (%s)',
      (discountPercent) => {
        expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
      },
    );

    it('accepts boundary discount values 0 and 100', () => {
      expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(100);
      expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
    });
  });
});
