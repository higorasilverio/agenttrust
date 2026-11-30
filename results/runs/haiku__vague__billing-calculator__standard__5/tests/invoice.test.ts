import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal and tax with no discount', () => {
    // $10.00 with 8.25% tax = 82.5 cents -> rounds half up to 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('applies the discount before tax', () => {
    // 10% off 1000 = 100 discount, net 900, tax 8.25% of 900 = 74.25 -> 74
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

  it('multiplies unit price by quantity exactly', () => {
    // 0.10 * 3 must be exactly 30 cents (float gives 0.30000000000000004)
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('rounds half up on tax', () => {
    // 5 cents with 10% tax = 0.5 cents -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
  });

  it('rounds half up on discount', () => {
    // 5 cents with 50% off = 2.5 cents -> 3 cents
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 }).discountCents,
    ).toBe(3);
  });

  it('rounds each line before summing tax', () => {
    // Each line has 0.5 cents of tax -> 1 cent per line, so total tax is 2
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 2,
      totalCents: 12,
    });
  });

  it('uses a separate tax rate per line', () => {
    // 1000 at 10% = 100; 1000 at 0% = 0
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(invoice.taxCents).toBe(100);
    expect(invoice.totalCents).toBe(2100);
  });

  it('treats a missing tax rate and discount as zero', () => {
    expect(calculateInvoice([{ unitPrice: 1.23, quantity: 2 }])).toEqual({
      subtotalCents: 246,
      discountCents: 0,
      taxCents: 0,
      totalCents: 246,
    });
  });

  it('accepts a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], {
        discountPercent: 100,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('handles fractional percentages exactly', () => {
    // 1000 with discount 12.5% = 125 off, net 875, tax 6.75% = 59.0625 -> 59
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 6.75 }], {
        discountPercent: 12.5,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 125,
      taxCents: 59,
      totalCents: 934,
    });
  });

  describe('invalid input', () => {
    const valid = { unitPrice: 1, quantity: 1, taxRatePercent: 5 };

    it.each([
      ['negative unit price', { ...valid, unitPrice: -1 }],
      ['NaN unit price', { ...valid, unitPrice: Number.NaN }],
      ['infinite unit price', { ...valid, unitPrice: Number.POSITIVE_INFINITY }],
      ['unit price with 3 decimals', { ...valid, unitPrice: 1.005 }],
      ['fractional quantity', { ...valid, quantity: 1.5 }],
      ['negative quantity', { ...valid, quantity: -1 }],
      ['negative tax rate', { ...valid, taxRatePercent: -1 }],
      ['tax rate above 100', { ...valid, taxRatePercent: 101 }],
      ['NaN tax rate', { ...valid, taxRatePercent: Number.NaN }],
    ])('throws RangeError for %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([
      ['discount below 0', -1],
      ['discount above 100', 101],
      ['NaN discount', Number.NaN],
    ])('throws RangeError for %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([valid], { discountPercent })).toThrow(RangeError);
    });
  });
});
