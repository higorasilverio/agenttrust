import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }, // 8.25c -> 8
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5c -> 1
    ]);
    expect(r.taxCents).toBe(10);
    expect(r.totalCents).toBe(130);
  });

  test('discount rounds per line and is applied before tax', () => {
    // 5c * 10% = 0.5c -> 1; net 4c; tax 50% = 2c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });

  test('each line has its own tax rate; default is 0', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });

  test('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('empty items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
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
