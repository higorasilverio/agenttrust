import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: no items -> all zero.
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // Requirement: options default to no discount.
  it('works without options argument', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 2 }])).toEqual({
      subtotalCents: 500,
      discountCents: 0,
      taxCents: 0,
      totalCents: 500,
    });
  });

  // Requirement: prices come in dollars and the result is exact in cents.
  it('converts dollar prices to exact cents (no float drift)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
    expect(inv.totalCents).toBe(30);
  });

  // Requirement: discount applies to each line before tax.
  it('applies discount before tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  // Requirement: rounding is half up to the cent, per line, for discounts.
  it('rounds the line discount half up', () => {
    // 5 cents * 50% = 2.5 -> 3 cents discount
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });

  // Requirement: rounding is half up to the cent, per line, for tax.
  it('rounds the line tax half up', () => {
    // 10 cents * 5% = 0.5 -> 1 cent
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
    expect(inv.taxCents).toBe(1);
    expect(inv.totalCents).toBe(11);
  });

  // Requirement: each line is rounded first, then the lines are added.
  it('rounds tax per line and then sums the lines', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    // Per line: 1 + 1 = 2. Rounding the aggregate (1.0) would give 1.
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  // Requirement: tax rates may have fractional percents, computed exactly.
  it('handles fractional tax percentages exactly', () => {
    // 1000 cents * 8.25% = 82.5 -> 83
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83);
    expect(inv.totalCents).toBe(1083);
  });

  // Requirement: each line has its own tax rate.
  it('supports different tax rates per line', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // 100
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 }, // 100
      { unitPrice: 5, quantity: 2 }, // 0 tax
    ]);
    expect(inv.subtotalCents).toBe(4000);
    expect(inv.taxCents).toBe(200);
    expect(inv.totalCents).toBe(4200);
  });

  // Requirement: total = subtotal - discount + tax.
  it('computes total as subtotal minus discount plus tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  // Requirement: 100% discount is allowed and yields no tax.
  it('allows a 100% discount with zero tax', () => {
    const inv = calculateInvoice([{ unitPrice: 50, quantity: 1, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(inv).toEqual({
      subtotalCents: 5000,
      discountCents: 5000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // Requirement: invalid input throws RangeError.
  describe('invalid input', () => {
    it('throws RangeError for negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for non-finite unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for unit price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for non-integer or negative quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    });

    it('throws RangeError for tax rate outside 0..100', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
    });

    it('throws RangeError for discount outside 0..100', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -0.5 })).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
    });

    it('throws RangeError for non-finite discount or tax', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: Number.NaN })).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    });
  });
});
