import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents for floating-point-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 5 cents * 10% = 0.5 cent -> 1 cent on each line
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(12);
  });

  test('each line has its own tax rate (fractional rates)', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount rounds half up per line and applies before tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2); // 0.5 -> 1 per line
    expect(r.taxCents).toBe(4); // net 4 * 50% = 2 per line
    expect(r.totalCents).toBe(10 - 2 + 4);
  });

  test('100% discount and empty invoice', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 500,
      discountCents: 500,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
