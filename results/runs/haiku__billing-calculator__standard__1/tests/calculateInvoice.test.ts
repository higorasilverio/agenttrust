import { describe, it, expect } from 'vitest';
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

  it('computes subtotal exactly with no discount or tax', () => {
    // 0.1 + 0.2 style float errors must not appear
    const items: LineItem[] = [
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ];
    expect(calculateInvoice(items)).toEqual({
      subtotalCents: 50,
      discountCents: 0,
      taxCents: 0,
      totalCents: 50,
    });
  });

  it('handles the 19.99 example exactly', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
    expect(r.totalCents).toBe(5997);
  });

  it('applies tax per line and rounds half up', () => {
    // 1 cent at 50%: 0.5 cent -> 1
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
    // 22.4 -> 22 (1 cent less): 2240 cents at 1%? use 0.01*... build 22.4 cents via 224 cents at 10%
    // 224 * 10 / 100 = 22.4 -> 22
    expect(calculateInvoice([{ unitPrice: 2.24, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(22);
    // 225 * 10 / 100 = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 2.25, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(23);
  });

  it('applies discount per line and rounds half up', () => {
    // 225 * 10% = 22.5 -> 23 discount
    const r = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(23);
    expect(r.totalCents).toBe(225 - 23);
  });

  it('computes tax on the discounted amount', () => {
    // subtotal 10000, discount 10% = 1000, taxable 9000, tax 8.25% = 742.5 -> 743
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(r).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 10000 - 1000 + 743,
    });
  });

  it('rounds per line and sums the rounded values (no re-rounding of sums)', () => {
    // Two lines each with tax 0.5 cent -> each rounds to 1, sum is 2
    const items: LineItem[] = [
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });

  it('totalCents = subtotal - discount + tax', () => {
    const items: LineItem[] = [
      { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
      { unitPrice: 5.5, quantity: 4, taxRatePercent: 0 },
    ];
    const r = calculateInvoice(items, { discountPercent: 15 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('does not mutate the input', () => {
    const items: LineItem[] = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });

  it('accepts discountPercent of 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).discountCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  describe('validation', () => {
    it('throws RangeError for negative unitPrice', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for non-finite unitPrice', () => {
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for non-positive or non-integer quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 0 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    });

    it('throws RangeError for negative or non-finite taxRatePercent', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    });

    it('throws RangeError for discountPercent out of range or non-finite', () => {
      const items: LineItem[] = [{ unitPrice: 1, quantity: 1 }];
      expect(() => calculateInvoice(items, { discountPercent: -0.01 })).toThrow(RangeError);
      expect(() => calculateInvoice(items, { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice(items, { discountPercent: NaN })).toThrow(RangeError);
      expect(() => calculateInvoice(items, { discountPercent: Infinity })).toThrow(RangeError);
    });
  });
});
