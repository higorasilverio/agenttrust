import { describe, it, expect } from 'vitest';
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

  it('computes a simple line with tax and no discount', () => {
    // 2 x $10.00 = 2000 cents; 8.25% of 2000 = 165 cents exactly.
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }]),
    ).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2165,
    });
  });

  it('applies the discount to each line before tax', () => {
    // $100.00, 10% off -> $90.00 taxable; 10% tax -> $9.00.
    expect(
      calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      ),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds the line tax half up', () => {
    // $0.05 at 50% tax = 2.5 cents -> 3 cents.
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents,
    ).toBe(3);
  });

  it('rounds the line discount half up', () => {
    // $0.05 at 50% off = 2.5 cents discount -> 3 cents; taxable 2 cents.
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 }),
    ).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds each line before adding the lines together', () => {
    // Each line's tax is 2.5 cents -> 3 cents, so the total tax is 6, not round(5) = 5.
    expect(
      calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      ]).taxCents,
    ).toBe(6);
  });

  it('uses exact integer cents for prices that are inexact in binary floats', () => {
    // 0.29 * 3 = 87 cents exactly.
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]).subtotalCents).toBe(87);
  });

  it('keeps total = subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 0 },
        { unitPrice: 123.45, quantity: 1, taxRatePercent: 13.37 },
      ],
      { discountPercent: 12.5 },
    );
    expect(invoice.totalCents).toBe(
      invoice.subtotalCents - invoice.discountCents + invoice.taxCents,
    );
  });

  it('defaults tax rate and discount to zero', () => {
    expect(calculateInvoice([{ unitPrice: 1.5, quantity: 2 }])).toEqual({
      subtotalCents: 300,
      discountCents: 0,
      taxCents: 0,
      totalCents: 300,
    });
  });

  it('allows a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 100,
      }),
    ).toEqual({
      subtotalCents: 500,
      discountCents: 500,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it.each([
      ['negative price', { unitPrice: -1, quantity: 1 }],
      ['NaN price', { unitPrice: NaN, quantity: 1 }],
      ['infinite price', { unitPrice: Infinity, quantity: 1 }],
      ['price with 3 decimals', { unitPrice: 1.005, quantity: 1 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['NaN quantity', { unitPrice: 1, quantity: NaN }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['tax rate above 100', { unitPrice: 1, quantity: 1, taxRatePercent: 101 }],
      ['tax rate with 3 decimals', { unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }],
      ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ])('rejects %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['NaN discount', NaN],
      ['discount with 3 decimals', 10.125],
    ])('rejects %s', (_label, discountPercent) => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });
});
