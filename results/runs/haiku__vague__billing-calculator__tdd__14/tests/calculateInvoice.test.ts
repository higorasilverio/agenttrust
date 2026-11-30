import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: prices are dollars and the result is exact, in whole cents.
  it('converts dollar prices to exact cents and multiplies by quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(invoice).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('is exact for decimal prices that are inexact in binary floating point', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point; the result must be 30 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  // Requirement: the invoice discount is applied to each line before tax.
  it('applies the discount to each line before computing tax', () => {
    // 10.00 with 10% off is 9.00; 10% tax on 9.00 is 0.90; total 9.90.
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  // Requirement: each line has its own tax rate.
  it('uses each line’s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    // Line taxes: 1.00 and 1.00.
    expect(invoice.taxCents).toBe(200);
    expect(invoice.subtotalCents).toBe(3000);
    expect(invoice.totalCents).toBe(3200);
  });

  // Requirement: the accounting system rounds half up to the cent on each line.
  it('rounds a half-cent tax amount up', () => {
    // 8.25% of 10.00 is 0.825 dollars = 82.5 cents, which rounds up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1083);
  });

  it('rounds a half-cent line discount up', () => {
    // 50% of 0.05 is 2.5 cents, which rounds up to 3.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('rounds a half-cent line tax up', () => {
    // 50% of 0.05 is 2.5 cents, which rounds up to 3.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
    expect(invoice.totalCents).toBe(8);
  });

  // Requirement: lines are rounded individually, then added (not rounded as a total).
  it('rounds each line before adding the lines together', () => {
    // Each line's tax is 2.5 cents -> 3 cents, so the sum is 6.
    // Rounding the aggregate (0.10 * 50% = 5 cents) would be wrong.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
  });

  // Requirement: total = subtotal - discount + tax.
  it('keeps totals consistent: total = subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 4.25, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  // Requirement: defaults — tax rate 0 and discount 0 when omitted.
  it('defaults tax rate and discount to zero when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1 }]);
    expect(invoice).toEqual({
      subtotalCents: 500,
      discountCents: 0,
      taxCents: 0,
      totalCents: 500,
    });
  });

  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('allows a 100% discount, which makes the total zero', () => {
    const invoice = calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(invoice.discountCents).toBe(2468);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(0);
  });

  // Requirement: invalid input throws a RangeError.
  describe('invalid input', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with more than 2 decimal places', [{ unitPrice: 1.005, quantity: 1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('throws RangeError for %s', (_label, items) => {
      expect(() => calculateInvoice(items as never)).toThrow(RangeError);
    });

    it.each([
      ['discount above 100', { discountPercent: 101 }],
      ['negative discount', { discountPercent: -1 }],
      ['NaN discount', { discountPercent: NaN }],
    ])('throws RangeError for %s', (_label, options) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], options)).toThrow(RangeError);
    });
  });
});
