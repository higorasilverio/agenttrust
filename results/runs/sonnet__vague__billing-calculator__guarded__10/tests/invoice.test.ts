import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(
      calculateInvoice([
        { unitPrice: 1.15, quantity: 1 },
        { unitPrice: 0.29, quantity: 1 },
      ]).subtotalCents,
    ).toBe(144);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent per line; two lines -> 2
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('each line uses its own tax rate (fractional rate)', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount is rounded half up per line and applied before tax', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(inv).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 0, totalCents: 5 });
    const inv2 = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    // 15 * 0.9 = 13.5 -> 14; tax 1.4 -> 1
    expect(inv2).toEqual({ subtotalCents: 15, discountCents: 1, taxCents: 1, totalCents: 15 });
  });

  test('100% and 0% discount', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }];
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 1998,
      discountCents: 1998,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
  });

  test('total = subtotal - discount + tax', () => {
    const inv = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  test('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: Infinity })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
