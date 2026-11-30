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

  it('sums exact cents without floating point drift', () => {
    // 0.1 + 0.2 in floating point is not exact; cents must be exact.
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(result).toEqual({ subtotalCents: 30, discountCents: 0, taxCents: 0, totalCents: 30 });
  });

  it('multiplies unit price by quantity', () => {
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(result.subtotalCents).toBe(5997);
    expect(result.totalCents).toBe(5997);
  });

  it('applies the invoice discount to each line before tax', () => {
    // 10.00 with 10% discount -> 9.00 net, then 10% tax -> 0.90
    const result = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds half up on the discount', () => {
    // 0.05 * 50% = 2.5 cents -> 3 cents discount, 2 cents net
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  it('rounds half up on tax', () => {
    // 0.05 * 50% = 2.5 cents -> 3 cents tax
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(3);
    expect(result.totalCents).toBe(8);
  });

  it('rounds each line separately, then adds the lines', () => {
    // Two lines of 2.5 cents tax each round to 3 each -> 6.
    // Rounding the combined 5 cents of tax would give 5, which is wrong here.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
  });

  it('uses a per-line tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 50, quantity: 2, taxRatePercent: 0 },
    ]);
    expect(result).toEqual({
      subtotalCents: 20000,
      discountCents: 0,
      taxCents: 825,
      totalCents: 20825,
    });
  });

  it('supports fractional percentages with up to 6 decimals', () => {
    // 10000 cents * 12.345678% = 1234.5678 cents -> 1235 cents
    const result = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 12.345678 }]);
    expect(result.taxCents).toBe(1235);
  });

  it('a 100% discount yields a zero total', () => {
    const result = calculateInvoice([{ unitPrice: 42.5, quantity: 2, taxRatePercent: 7 }], {
      discountPercent: 100,
    });
    expect(result).toEqual({ subtotalCents: 8500, discountCents: 8500, taxCents: 0, totalCents: 0 });
  });

  it('accepts zero quantity and zero price lines', () => {
    const result = calculateInvoice([
      { unitPrice: 0, quantity: 5 },
      { unitPrice: 9.99, quantity: 0 },
    ]);
    expect(result.totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: Number.NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['tax rate above 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
    ])('%s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['NaN discount', Number.NaN],
    ])('%s', (_label, discountPercent) => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  });
});
