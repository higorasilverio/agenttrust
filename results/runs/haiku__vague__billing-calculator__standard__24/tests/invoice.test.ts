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

  it('sums line subtotals without discount or tax by default', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('is exact where binary floats are not (0.1 * 3)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('applies tax with a fractional rate exactly (8.25% of $100.00)', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 10000,
      discountCents: 0,
      taxCents: 825,
      totalCents: 10825,
    });
  });

  it('rounds half up on tax (0.5 cent becomes 1 cent)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(6);
  });

  it('rounds each line before adding the lines together', () => {
    // Each line's tax is 0.5 cent -> 1 cent, so two lines give 2 cents,
    // not the 1 cent that a single rounding of the combined amount would give.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.subtotalCents).toBe(10);
    expect(invoice.taxCents).toBe(2);
  });

  it('rounds half up on discount (2.5 cents becomes 3 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('applies the discount to each line before tax', () => {
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('computes a mixed invoice line by line', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 5, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    // Line 1: subtotal 5997, discount 599.7 -> 600, discounted 5397, tax 445.2525 -> 445
    // Line 2: subtotal 500, discount 50, discounted 450, tax 0
    expect(invoice).toEqual({
      subtotalCents: 6497,
      discountCents: 650,
      taxCents: 445,
      totalCents: 6292,
    });
  });

  it('accepts a fractional discount percentage', () => {
    // 12.5% of 1000 cents = 125 cents
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 });
    expect(invoice.discountCents).toBe(125);
    expect(invoice.totalCents).toBe(875);
  });

  it('accepts a 0% and 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('accepts a quantity of 0', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('%s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['discount below 0', -1],
      ['discount above 100', 100.01],
      ['NaN discount', NaN],
    ])('%s', (_label, discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });

    it('rejects a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});
