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
        { unitPrice: 0.05, quantity: 1 },
      ]).subtotalCents,
    ).toBe(120);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent per line; two lines -> 2
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('each line has its own tax rate, fractional rates work', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount is rounded half up per line and applied before tax', () => {
    // 5 cents * 10% = 0.5 -> 1 cent discount; remaining 4 cents, 50% tax = 2
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(5 - 1 + 2);
  });

  test('100% discount and zero quantity', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0 }]).totalCents).toBe(0);
  });

  test('invalid input throws RangeError', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
