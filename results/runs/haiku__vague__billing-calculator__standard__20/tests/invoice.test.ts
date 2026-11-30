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

  it('sums quantity times unit price exactly, without float drift', () => {
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(result).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });

  it('applies no tax or discount by default', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(result.totalCents).toBe(2000);
    expect(result.taxCents).toBe(0);
    expect(result.discountCents).toBe(0);
  });

  it('rounds half up on tax (0.5 cent rounds to 1 cent)', () => {
    // 0.10 * 5% = 0.005 dollars = 0.5 cents -> 1 cent
    const result = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
    expect(result.taxCents).toBe(1);
    expect(result.totalCents).toBe(11);
  });

  it('handles decimal tax rates exactly (8.25%)', () => {
    // 10.00 * 8.25% = 82.5 cents -> 83 cents
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(result.taxCents).toBe(83);
    expect(result.totalCents).toBe(1083);
  });

  it('rounds tax per line, then adds lines (not on the aggregate)', () => {
    // Each line: 0.10 * 5% = 0.5 cents -> 1 cent each, so total tax is 2 cents.
    // Aggregate would be 1.0 cent -> 1 cent, which is wrong for this system.
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(result.taxCents).toBe(2);
  });

  it('applies each line its own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(100);
    expect(result.totalCents).toBe(2100);
  });

  it('applies the invoice discount to each line before tax', () => {
    // 100.00 with 10% discount -> 90.00 net, then 10% tax on 90.00 = 9.00
    const result = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds the line discount half up', () => {
    // 0.05 with 50% discount -> 2.5 cents discount -> 3 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
    expect(result.totalCents).toBe(2);
  });

  it('computes the total as subtotal minus discount plus tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 12.34, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 5 },
      ],
      { discountPercent: 15.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
    expect(Number.isInteger(result.totalCents)).toBe(true);
  });

  it('accepts zero quantity and zero price', () => {
    const result = calculateInvoice([
      { unitPrice: 0, quantity: 5, taxRatePercent: 10 },
      { unitPrice: 9.99, quantity: 0 },
    ]);
    expect(result.totalCents).toBe(0);
  });

  it('accepts a 100% discount', () => {
    const result = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(result).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects a non-array items value', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });

    it.each([
      ['negative price', { unitPrice: -1, quantity: 1 }],
      ['price with 3 decimal places', { unitPrice: 1.234, quantity: 1 }],
      ['NaN price', { unitPrice: NaN, quantity: 1 }],
      ['Infinity price', { unitPrice: Infinity, quantity: 1 }],
      ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
      ['negative quantity', { unitPrice: 1, quantity: -1 }],
      ['NaN quantity', { unitPrice: 1, quantity: NaN }],
      ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      ['tax rate above 100', { unitPrice: 1, quantity: 1, taxRatePercent: 101 }],
      ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ])('rejects %s', (_label, item) => {
      expect(() => calculateInvoice([item])).toThrow(RangeError);
    });

    it.each([
      ['discount above 100', { discountPercent: 101 }],
      ['negative discount', { discountPercent: -1 }],
      ['NaN discount', { discountPercent: NaN }],
    ])('rejects %s', (_label, options) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], options)).toThrow(RangeError);
    });
  });
});
