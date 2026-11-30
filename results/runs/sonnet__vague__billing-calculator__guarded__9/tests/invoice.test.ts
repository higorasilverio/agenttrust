import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('prices in dollars are exact in cents (no float drift)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 1 }]).subtotalCents).toBe(110);
  });

  test('tax rounds half up per line, then lines are added', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
    ]);
    expect(r.taxCents).toBe(2); // summing first would give 1
    expect(r.totalCents).toBe(22);
  });

  test('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });

  test('fractional tax rates like 8.25 and 8.875', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83); // 82.5
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(89); // 88.75
  });

  test('discount rounds half up per line and is applied before tax', () => {
    // 105c, 50% => 52.5 -> 53 discount, net 52, tax 10% = 5.2 -> 5
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 105, discountCents: 53, taxCents: 5, totalCents: 57 });
  });

  test('discount is summed per line, not on the total', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6); // 2.5 -> 3 each
  });

  test('100% discount gives zero tax and total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('zero quantity is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  test('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    const ok = { unitPrice: 1, quantity: 1 };
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    expect(bad([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ ...ok, taxRatePercent: NaN }])).toThrow(RangeError);
    expect(bad([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: NaN })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
