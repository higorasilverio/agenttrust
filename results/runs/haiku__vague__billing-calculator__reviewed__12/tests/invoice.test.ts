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

  it('computes subtotal and tax for a simple line', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }]);
    // gross 2000 cents, tax 2000 * 8.25% = 165 cents exactly
    expect(result).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165 });
  });

  it('applies the discount before tax', () => {
    const result = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    // gross 10000, discount 1000, taxable 9000, tax 900
    expect(result).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  it('rounds half up on the tax of each line', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(3);
    expect(result.totalCents).toBe(8);
  });

  it('rounds half up on the discount of each line', () => {
    // 5 cents * 50% = 2.5 cents discount -> 3 cents; taxable 2 cents, no tax
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  it('rounds each line before adding the lines', () => {
    // each line tax is 2.5 cents -> 3, so the sum is 6 (not round(5) = 5)
    const line = { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 };
    const result = calculateInvoice([line, line]);
    expect(result.taxCents).toBe(6);
  });

  it('is exact for values that are not representable in binary floats', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point
    const result = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(result.subtotalCents).toBe(30);
    expect(result.totalCents).toBe(30);
  });

  it('handles fractional tax rates exactly', () => {
    // 10.00 at 8.25%: 1000 * 825 / 10000 = 82.5 -> 83
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(result.taxCents).toBe(83);
  });

  it('uses defaults when options and tax rate are omitted', () => {
    const result = calculateInvoice([{ unitPrice: 1.5, quantity: 2 }]);
    expect(result).toEqual({ subtotalCents: 300, discountCents: 0, taxCents: 0, totalCents: 300 });
  });

  it('accepts a 100% discount and a zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 500,
      discountCents: 500,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).subtotalCents).toBe(0);
  });

  describe('invalid input', () => {
    it.each([
      ['items is not an array', () => calculateInvoice({} as never)],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinite unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 10.005, quantity: 1 }])],
      ['unit price with tiny exponent', () => calculateInvoice([{ unitPrice: 1e-7, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ])('throws RangeError for %s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
