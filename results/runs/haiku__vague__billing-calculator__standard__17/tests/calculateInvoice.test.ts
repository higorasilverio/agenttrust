import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal and total without discount or tax', () => {
    expect(calculateInvoice([{ unitPrice: 4.99, quantity: 2 }])).toEqual({
      subtotalCents: 998,
      discountCents: 0,
      taxCents: 0,
      totalCents: 998,
    });
  });

  it('avoids binary floating point error (0.1 * 3 is exactly 30 cents)', () => {
    const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(result.subtotalCents).toBe(30);
    expect(result.totalCents).toBe(30);
  });

  it('rounds half up on tax: 10.00 * 3 at 8.25% = 247.5 cents -> 248', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]);
    expect(result).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 248,
      totalCents: 3248,
    });
  });

  it('rounds half up on discount: 0.05 at 50% off = 2.5 cents -> 3 cents', () => {
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
    expect(result.totalCents).toBe(2);
  });

  it('applies the discount before tax on each line', () => {
    const result = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // discount 10.00, taxable 90.00, tax 9.00
    expect(result).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds each line before summing lines', () => {
    // Each line's tax is 0.025 cents -> 2.5 cents -> rounds to 3 per line.
    // Two lines: 3 + 3 = 6, not round(5) = 5.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
  });

  it('uses per-line tax rates', () => {
    const result = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 12.5 }, // 12.5 -> 13
      { unitPrice: 1, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 2, quantity: 1, taxRatePercent: 5 }, // 10
    ]);
    expect(result.taxCents).toBe(23);
    expect(result.subtotalCents).toBe(400);
    expect(result.totalCents).toBe(423);
  });

  it('accepts a 100% discount', () => {
    const result = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], {
      discountPercent: 100,
    });
    expect(result).toEqual({
      subtotalCents: 999,
      discountCents: 999,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts zero quantity lines', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it.each([
      ['negative unit price', { unitPrice: -1, quantity: 1 }],
      ['NaN unit price', { unitPrice: NaN, quantity: 1 }],
      ['Infinity unit price', { unitPrice: Infinity, quantity: 1 }],
      ['unit price with 3 decimals', { unitPrice: 1.005, quantity: 1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ])('rejects %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([-0.01, 100.01, 101, NaN])('rejects discountPercent %s', (discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });
  });
});
