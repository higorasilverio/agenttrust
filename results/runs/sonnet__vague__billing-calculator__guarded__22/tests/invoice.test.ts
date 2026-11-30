import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents for float-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  test('tax rounds half up per line, then lines are added', () => {
    // 10c * 5% = 0.5c -> 1c per line
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });
  test('each line uses its own tax rate (8.25%)', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(83); // 82.5 -> 83
  });
  test('discount applies per line before tax, rounded half up', () => {
    // 5c * 10% = 0.5c -> 1c discount per line
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(2);
    expect(inv.totalCents).toBe(8);
  });
  test('100% discount gives zero total and zero tax', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(inv).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  test('defaults: no tax rate and no discount', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], {}).totalCents).toBe(100);
  });
  test('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ ...ok, unitPrice: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: 1.005 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: NaN }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, quantity: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice(null as never)).toThrow(RangeError);
  });
});
