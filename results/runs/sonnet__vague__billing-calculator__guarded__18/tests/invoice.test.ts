import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents from float-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });

  test('tax rounds half up per line, then sums', () => {
    // 0.10 * 5% = 0.005 -> 1 cent per line
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('each line has its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount rounds half up per line, applied before tax', () => {
    // 0.05 * 10% = 0.5 cent -> 1 per line
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(2);
    expect(inv.totalCents).toBe(8);
    const t = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], { discountPercent: 15 });
    expect(t).toEqual({ subtotalCents: 999, discountCents: 150, taxCents: 59, totalCents: 908 });
  });

  test('100% discount and empty list', () => {
    const full = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 9 }], { discountPercent: 100 });
    expect(full.totalCents).toBe(0);
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('invalid input throws RangeError', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
