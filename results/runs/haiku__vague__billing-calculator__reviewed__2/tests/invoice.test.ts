import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal exactly in cents with no tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 3000,
    });
  });

  it('avoids floating point drift (0.1 + 0.2 style prices)', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('rounds half up on tax: 5 cents at 50% is 2.5 -> 3 cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 3,
      totalCents: 8,
    });
  });

  it('rounds each line before adding lines (not the sum)', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3 cents, so total tax is 6, not round(5) = 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.totalCents).toBe(16);
  });

  it('applies discount before tax', () => {
    // 1000 cents, 10% off -> 100 discount, 900 taxable, 8.25% of 900 = 74.25 -> 74.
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

  it('rounds the discount half up per line', () => {
    // 5 cents at 50% off = 2.5 -> discount 3, discounted 2, no tax.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('supports fractional discount percentages', () => {
    // 100 cents at 12.5% = 12.5 -> 13 cents.
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 12.5 });
    expect(invoice.discountCents).toBe(13);
    expect(invoice.totalCents).toBe(87);
  });

  it('supports tax rates with more than two decimal places', () => {
    // 10000 cents * 8.257% = 825.7 -> 826.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.257 }]);
    expect(invoice.taxCents).toBe(826);
    expect(invoice.totalCents).toBe(10826);
  });

  it('uses each line own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(invoice.taxCents).toBe(100 + 50);
    expect(invoice.totalCents).toBe(3000 + 150);
  });

  it('accepts a zero quantity line as zero', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('treats 100% discount as fully discounted', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(invoice).toEqual({
      subtotalCents: 1998,
      discountCents: 1998,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it.each<[string, () => unknown]>([
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['tax rate over 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
      ['discount over 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ])('rejects %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
