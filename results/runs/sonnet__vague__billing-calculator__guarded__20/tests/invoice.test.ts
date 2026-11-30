import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents, no float drift (0.1 * 3, 1.15 * 100)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });

  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 0.10 * 5% = 0.5c -> 1c each; two lines -> 2c (rounding the sum would give 1c)
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount applied per line before tax, rounded half up per line', () => {
    // 5c line: 10% = 0.5c -> 1c discount; net 4c; 50% tax = 2c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });

  test('discount of 100 gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('quantity zero is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  test.each([
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['discount above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['discount below 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['non-array items', null, {}],
  ])('throws RangeError: %s', (_name, items, opts) => {
    expect(() => calculateInvoice(items as never, opts)).toThrow(RangeError);
  });
});
