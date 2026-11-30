import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('spec', () => {
  test('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  test('exact cents for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  test('tax rounds half up per line, then sums', () => {
    // 0.10 * 5% = 0.005 -> 1 cent per line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  test('each line has its own tax rate (fractional rate)', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });
  test('discount rounds half up per line, applied before tax', () => {
    // 0.05 * 10% = 0.005 -> 1 cent discount each line
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  test('tax computed on discounted line', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], { discountPercent: 15 });
    // discount 149.85 -> 150; net 849; tax 59.43 -> 59
    expect(r).toEqual({ subtotalCents: 999, discountCents: 150, taxCents: 59, totalCents: 908 });
  });
  test('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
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
