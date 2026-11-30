import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  test('tax rounds half up per line, then lines are summed', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  test('fractional tax rate 8.25%', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  test('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  test('discount rounds half up per line and is applied before tax', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });
  test('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  test('defaults: no options, no tax', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }]).totalCents).toBe(100);
  });
  test.each([
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['Infinity tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }], {}],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['discount < 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['non-array items', null, {}],
  ])('throws RangeError: %s', (_name, items, opts) => {
    expect(() => calculateInvoice(items as any, opts)).toThrow(RangeError);
  });
});
