import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 0.05 * 10% = 0.5c -> 1c on each line
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(12);
  });

  test('half-cent boundary at 8.25%', () => {
    // 10.00 * 8.25% = 82.5c -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('each line has its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(150);
  });

  test('discount is applied per line before tax, rounded per line', () => {
    // 15c with 10% off: net 13.5c -> 14, discount 1c; tax 10% of 14c = 1.4 -> 1
    const inv = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(inv).toEqual({ subtotalCents: 15, discountCents: 1, taxCents: 1, totalCents: 15 });
  });

  test('100% discount and empty invoice', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1998,
      discountCents: 1998,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('total = subtotal - discount + tax', () => {
    const inv = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  test('invalid input throws RangeError', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }),
    ];
    for (const fn of bad) expect(fn).toThrow(RangeError);
  });
});
