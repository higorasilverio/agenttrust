import { describe, expect, it } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('rounds half up on tax for a single line', () => {
    // 1000 cents * 8.25% = 82.5 cents -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('multiplies unit price by quantity exactly', () => {
    // 19.99 * 3 = 59.97 -> 5997 cents, no float drift
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('handles 0.1 style prices without binary float error', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('rounds the discount half up per line', () => {
    // 1 cent * 50% = 0.5 -> 1 cent discount
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 1,
      discountCents: 1,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('applies the discount before tax', () => {
    // 10000 - 10% discount (1000) = 9000; tax 10% of 9000 = 900
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds tax per line before adding lines together', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3 cents. Summing then rounding would give 5.
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ];
    expect(calculateInvoice(items)).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 6,
      totalCents: 16,
    });
  });

  it('uses a different tax rate per line', () => {
    const items: LineItem[] = [
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 }, // 50 cents tax
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 }, // 0 tax
      { unitPrice: 20, quantity: 2, taxRatePercent: 7.5 }, // 4000 * 7.5% = 300 tax
    ];
    const invoice = calculateInvoice(items);
    expect(invoice.subtotalCents).toBe(6000);
    expect(invoice.taxCents).toBe(350);
    expect(invoice.totalCents).toBe(6350);
  });

  it('treats missing discount and tax as zero', () => {
    expect(calculateInvoice([{ unitPrice: 4.2, quantity: 2 }])).toEqual({
      subtotalCents: 840,
      discountCents: 0,
      taxCents: 0,
      totalCents: 840,
    });
  });

  it('accepts a zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).subtotalCents).toBe(0);
  });

  it('accepts a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 500,
      discountCents: 500,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input', () => {
    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as LineItem[])).toThrow(RangeError);
    });

    it('throws RangeError for a unit price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for negative or non-finite unit prices', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-integer or negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    });

    it('throws RangeError for a tax rate outside 0 to 100', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
    });

    it('throws RangeError for a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -0.5 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });
  });
});
