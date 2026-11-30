import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement coverage map (SPEC.md -> tests):
//  R1 exported calculateInvoice(items, options) returning an Invoice     -> "returns an Invoice with all four cent fields"
//  R2 prices in dollars, exact whole-cent result                          -> "converts dollar prices to exact cents", "has no binary floating-point drift"
//  R3 discount applied to each line before tax                            -> "applies the discount before tax on each line"
//  R4 each line has its own tax rate                                      -> "uses each line's own tax rate"
//  R5 per-line half-up rounding, then sum the lines                       -> "rounds half up per line (discount)", "rounds half up per line (tax)", "sums rounded per-line tax, not aggregate tax"
//  R6 invalid input throws RangeError                                     -> "throws RangeError for invalid input"
//  R7 discount range 0..100                                               -> "accepts discount bounds 0 and 100", "rejects discounts outside 0..100"
//  R8 unitPrice at most 2 decimal places                                  -> "rejects unitPrice with more than 2 decimals"
//  R9 defaults: discount 0, tax rate 0                                    -> "defaults discount and tax to zero"

describe('calculateInvoice', () => {
  test('returns an Invoice with all four cent fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(invoice).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
  });

  test('converts dollar prices to exact cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('has no binary floating-point drift', () => {
    // 0.07 * 100 is 7.000000000000001 in floats; the result must still be exact.
    const invoice = calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]);
    expect(invoice.subtotalCents).toBe(7);
    expect(Number.isInteger(invoice.totalCents)).toBe(true);
  });

  test('defaults discount and tax to zero', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  test('applies the discount before tax on each line', () => {
    // 100 with 10% off -> 90 taxable, 10% tax on 90 -> 9.00
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('uses each line\'s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // tax 100
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // tax 200
      { unitPrice: 10, quantity: 1 }, // no tax
    ]);
    expect(invoice.taxCents).toBe(300);
    expect(invoice.totalCents).toBe(3000 + 300);
  });

  test('supports fractional tax rates exactly', () => {
    // 9.99 * 1 = 999 cents; 8.25% tax -> 82.4175 -> 82
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(82);
    expect(invoice.totalCents).toBe(999 + 82);
  });

  test('rounds half up per line (discount)', () => {
    // 0.05 * 1 = 5 cents; 50% off = 2.5 cents -> 3 (half up, not banker's 2)
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('rounds half up per line (tax)', () => {
    // 0.05 with 10% tax -> 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(6);
  });

  test('sums rounded per-line tax, not aggregate tax', () => {
    // Each line: 0.5 cent tax -> rounds to 1 each, total 2. Aggregate 1 cent would round to 0 or 1.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('accepts discount bounds 0 and 100', () => {
    const items = [{ unitPrice: 10, quantity: 1, taxRatePercent: 5 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
    const full = calculateInvoice(items, { discountPercent: 100 });
    expect(full).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  test('rejects discounts outside 0..100', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    expect(() => calculateInvoice(items, { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice(items, { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice(items, { discountPercent: NaN })).toThrow(RangeError);
  });

  test('rejects unitPrice with more than 2 decimals', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('throws RangeError for invalid input', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  test('handles an empty item list as a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});
