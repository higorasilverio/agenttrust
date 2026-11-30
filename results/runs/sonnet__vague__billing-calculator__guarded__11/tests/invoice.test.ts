import { describe, expect, test } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  test('exact whole cents, no float error', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 1.15, quantity: 1 },
    ]);
    expect(r.subtotalCents).toBe(145);
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 0.10 * 5% = 0.5c -> 1c on each line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('each line has its own tax rate; fractional rates are exact', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount is applied per line (half up) before tax', () => {
    // discount 10.5c -> 11c, net 94c, tax 9.4c -> 9c
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 105, discountCents: 11, taxCents: 9, totalCents: 103 });
  });

  test('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('100% discount is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  const bad: Array<[string, LineItem[], { discountPercent?: number }]> = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['negative discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
  ];
  test.each(bad)('invalid input throws RangeError: %s', (_name, items, opts) => {
    expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
  });
});
