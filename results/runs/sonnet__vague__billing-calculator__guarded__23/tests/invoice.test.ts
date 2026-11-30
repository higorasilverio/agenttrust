import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]).totalCents).toBe(30);
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 0.10 * 5% = 0.5 cent -> 1 cent per line; two lines -> 2
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('tax rounds down below half', () => {
    expect(calculateInvoice([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0);
  });

  test('fractional tax rate 8.25%', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('discount applies per line with half-up rounding', () => {
    // 0.05 * 10% = 0.5 cent -> 1 cent per line
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });

  test('tax is computed on the discounted line, each line with its own rate', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 50, quantity: 2, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      ],
      { discountPercent: 50 },
    );
    expect(r).toEqual({ subtotalCents: 11000, discountCents: 5500, taxCents: 500, totalCents: 6000 });
  });

  test('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 999, discountCents: 999, taxCents: 0, totalCents: 0 });
  });

  test('zero quantity is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  test('invalid input throws RangeError', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: Infinity }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.5 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
