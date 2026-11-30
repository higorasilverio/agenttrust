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

  it('computes a single line with discount and tax', () => {
    // 3 x $10.00 = 3000c; 10% discount = 300c; net 2700c; 8.25% tax = 222.75 -> 223c
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 10 }),
    ).toEqual({ subtotalCents: 3000, discountCents: 300, taxCents: 223, totalCents: 2923 });
  });

  it('applies no tax or discount by default', () => {
    expect(calculateInvoice([{ unitPrice: 1.5, quantity: 2 }])).toEqual({
      subtotalCents: 300,
      discountCents: 0,
      taxCents: 0,
      totalCents: 300,
    });
  });

  it('rounds half up on each line for tax', () => {
    // 5c with 50% tax = 2.5c -> 3c
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(3);
    // 5c with 10% tax = 0.5c -> 1c
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
    // 4c with 10% tax = 0.4c -> 0c
    expect(calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(0);
  });

  it('rounds half up on each line for discount', () => {
    // 5c with 50% discount = 2.5c -> discount 3c, net 2c
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds per line and then sums, not after summing', () => {
    // Each line: 1c tax at 50% -> 0.5c -> 1c. Two lines -> 2c, not round(1c) = 1c.
    const result = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(2);
  });

  it('applies the discount before tax on each line', () => {
    // 100c, 50% discount -> 50c net, 10% tax -> 5c
    const result = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 50,
    });
    expect(result).toEqual({ subtotalCents: 100, discountCents: 50, taxCents: 5, totalCents: 55 });
  });

  it('handles a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1998,
      discountCents: 1998,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('is exact where floating point is not (0.1 + 0.2 style cases)', () => {
    // 0.1 * 3 = 0.30000000000000004 in floats; must be exactly 30 cents.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('sums multiple lines with different tax rates', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 20, quantity: 2, taxRatePercent: 10 },
    ]);
    // tax: 1000 * 5% = 50; 4000 * 10% = 400
    expect(result).toEqual({ subtotalCents: 5000, discountCents: 0, taxCents: 450, totalCents: 5450 });
  });

  it('throws RangeError for invalid items', () => {
    expect(() => calculateInvoice(null as unknown as never)).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid discount', () => {
    expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('accepts boundary discounts 0 and 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([], { discountPercent: 100 })).not.toThrow();
  });
});
