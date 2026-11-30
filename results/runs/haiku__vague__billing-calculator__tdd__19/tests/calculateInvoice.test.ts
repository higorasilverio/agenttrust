import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: prices are dollars; the result is exact, in whole cents.
  it('sums unit price times quantity in exact cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 10.5, quantity: 2 }]);
    expect(invoice).toEqual({ subtotalCents: 2100, discountCents: 0, taxCents: 0, totalCents: 2100 });
  });

  it('avoids floating point drift (0.1 * 3 is exactly 30 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('returns all zeros for an empty invoice and uses default options', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  // Requirement: invoice discount is applied to each line before tax.
  it('applies the discount to each line before tax', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // discount 1000 cents, net 9000, tax 10% of 9000 = 900, total 9900
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  // Requirement: each line has its own tax rate.
  it('uses each line\'s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // tax 100
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },  // tax 100
    ]);
    expect(invoice.taxCents).toBe(200);
    expect(invoice.totalCents).toBe(3200);
  });

  it('treats a missing tax rate as 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  it('supports tax rates with two decimal places (8.25%)', () => {
    // 19.99 -> 1999 cents; 1999 * 8.25% = 164.9175 -> 165 cents
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 1999, discountCents: 0, taxCents: 165, totalCents: 2164 });
  });

  // Requirement: round half up to the cent on each line, then add the lines.
  it('rounds a half cent up on the line tax', () => {
    // 10 cents * 25% = 2.5 cents -> 3
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 25 }]);
    expect(invoice.taxCents).toBe(3);
  });

  it('rounds per line, not on the aggregate', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3. Two lines -> 6.
    // Rounding the aggregate would give 10 * 50% = 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.totalCents).toBe(16);
  });

  it('rounds a half cent up on the line discount', () => {
    // 5 cents * 50% = 2.5 -> discount 3, net 2, no tax
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  it('keeps total = subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 4.5, quantity: 7, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  // Requirement: invalid input throws RangeError.
  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['tax rate above 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
      ['tax rate with 3 decimals', [{ unitPrice: 1, quantity: 1, taxRatePercent: 8.255 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ])('rejects %s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['discount with 3 decimals', 1.005],
      ['NaN discount', NaN],
    ])('rejects %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
    });
  });
});
