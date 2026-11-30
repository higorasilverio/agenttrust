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
        { unitPrice: 0.07, quantity: 1 },
      ]).subtotalCents,
    ).toBe(122);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 10c * 5% = 0.5c -> 1c per line; two lines -> 2c (not 1c)
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount is rounded half up per line and applied before tax', () => {
    // 10c line, 5% discount = 0.5c -> 1c; net 9c; tax 10% = 0.9c -> 1c
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 10 }], { discountPercent: 5 });
    expect(r).toEqual({ subtotalCents: 10, discountCents: 1, taxCents: 1, totalCents: 10 });
  });

  test('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('fractional discount percent is exact', () => {
    // 101c * 12.5% = 12.625c -> 13
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(13);
  });

  test('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
