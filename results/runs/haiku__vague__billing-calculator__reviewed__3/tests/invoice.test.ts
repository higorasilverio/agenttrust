import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns all zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal, tax and total with no discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }]);
    expect(invoice).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 200,
      totalCents: 2200,
    });
  });

  it('defaults tax to 0 and discount to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 4.5, quantity: 2 }]);
    expect(invoice).toEqual({
      subtotalCents: 900,
      discountCents: 0,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('applies the discount before tax', () => {
    // Discount first: 10000 - 1000 = 9000, tax 10% of 9000 = 900.
    // (Tax before discount would give a total of 10000.)
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds half up on the discount of a line', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents discount, net 2 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds half up on the tax of a line', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents tax.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
    expect(invoice.totalCents).toBe(8);
  });

  it('rounds each line before adding the lines', () => {
    // Two lines of 2.5 cents tax each round to 3 each (total 6),
    // not 2.5 + 2.5 = 5 rounded once.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.subtotalCents).toBe(10);
    expect(invoice.totalCents).toBe(16);
  });

  it('is exact for values that are inexact in binary floating point', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3, taxRatePercent: 0 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('handles fractional tax rates exactly', () => {
    // 19.99 * 3 = 59.97 -> 5997 cents; 8.25% of 5997 = 494.9025 -> 495 cents.
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 495,
      totalCents: 6492,
    });
  });

  it('accepts a discount of 0 and of 100', () => {
    const items = [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1100);
    expect(calculateInvoice(items, { discountPercent: 100 }).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    const valid = { unitPrice: 1, quantity: 1, taxRatePercent: 0 };

    it.each([
      ['negative unit price', { ...valid, unitPrice: -1 }],
      ['NaN unit price', { ...valid, unitPrice: NaN }],
      ['infinite unit price', { ...valid, unitPrice: Infinity }],
      ['unit price with 3 decimals', { ...valid, unitPrice: 0.001 }],
      ['fractional quantity', { ...valid, quantity: 1.5 }],
      ['negative quantity', { ...valid, quantity: -1 }],
      ['NaN quantity', { ...valid, quantity: NaN }],
      ['negative tax rate', { ...valid, taxRatePercent: -1 }],
      ['infinite tax rate', { ...valid, taxRatePercent: Infinity }],
      ['tax rate with too many decimals', { ...valid, taxRatePercent: 0.0000001 }],
    ])('rejects %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([-1, 100.01, 101, NaN, Infinity])('rejects discountPercent %s', (discountPercent) => {
      expect(() => calculateInvoice([valid], { discountPercent })).toThrow(RangeError);
    });
  });
});
