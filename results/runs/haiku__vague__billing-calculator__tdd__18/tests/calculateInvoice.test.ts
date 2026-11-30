import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: prices are dollars; the subtotal is exact, in whole cents.
  it('computes the subtotal of a single line in cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 12.34, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 3702,
      discountCents: 0,
      taxCents: 0,
      totalCents: 3702,
    });
  });

  // Requirement: the invoice discount is applied to each line.
  it('applies the invoice discount to each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 2 }], { discountPercent: 15 });
    expect(invoice).toEqual({
      subtotalCents: 4000,
      discountCents: 600,
      taxCents: 0,
      totalCents: 3400,
    });
  });

  // Requirement: each line has its own tax rate, charged on the discounted line.
  it('charges each line its own tax rate on the discounted amount', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 20, quantity: 2, taxRatePercent: 10 }],
      { discountPercent: 15 },
    );
    expect(invoice).toEqual({
      subtotalCents: 4000,
      discountCents: 600,
      taxCents: 340,
      totalCents: 3740,
    });
  });

  // Requirement: the accounting system rounds half up to the cent on each line.
  it('rounds tax half up on each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83); // 82.5 cents rounds up to 83
    expect(invoice.totalCents).toBe(1083);
  });

  // Requirement: rounding happens per line, then the lines are added.
  it('rounds tax per line, then sums the lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    // 0.5 cent rounds up to 1 on each line; a whole-invoice rounding would give 1.
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(4);
  });

  // Requirement: discount is rounded half up per line (2.5 cents -> 3).
  it('rounds discount half up on each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  // Requirement: the result must be exact (no floating-point drift at half-cent boundaries).
  it('computes an exact half-cent tax with a fractional rate', () => {
    // 10000 cents * 0.285% = 28.5 cents exactly, which rounds half up to 29.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 0.285 }]);
    expect(invoice.taxCents).toBe(29);
    expect(invoice.totalCents).toBe(10029);
  });

  // Requirement: rates and discounts are limited to 4 decimal places so arithmetic stays exact.
  it('throws RangeError for a tax rate with more than 4 decimal places', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.12345 }]),
    ).toThrow(RangeError);
  });

  // Requirement: invalid input throws a RangeError.
  describe('invalid input', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }], {}],
      ['unit price with more than 2 decimals', [{ unitPrice: 1.005, quantity: 1 }], {}],
      ['non-finite unit price', [{ unitPrice: Number.NaN, quantity: 1 }], {}],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }], {}],
      ['discount below 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
      ['discount above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ])('throws RangeError for %s', (_name, items, options) => {
      expect(() => calculateInvoice(items, options)).toThrow(RangeError);
    });
  });
});
