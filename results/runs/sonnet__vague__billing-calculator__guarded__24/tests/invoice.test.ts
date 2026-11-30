import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]).totalCents).toBe(30);
  });

  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('tax rounds half up per line, then lines are added', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('tax rounds down below half', () => {
    expect(calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(0);
  });

  test('fractional tax rate 8.25%', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('different tax rates per line', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(300);
    expect(inv.totalCents).toBe(3300);
  });

  test('discount rounds half up per line and is applied before tax', () => {
    const inv = calculateInvoice([{ unitPrice: 1.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(inv).toEqual({ subtotalCents: 105, discountCents: 53, taxCents: 5, totalCents: 57 });
  });

  test('discountCents is the sum of per-line discounts', () => {
    const items = [
      { unitPrice: 0.05, quantity: 1 },
      { unitPrice: 0.05, quantity: 1 },
    ];
    expect(calculateInvoice(items, { discountPercent: 50 }).discountCents).toBe(6);
  });

  test('0% and 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).discountCents).toBe(0);
  });

  test('zero quantity is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const cases: [string, () => unknown][] = [
      ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
      ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
      ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
      ['3 decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
      ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
      ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
      ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
      ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
      ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
      ['discount < 0', () => calculateInvoice([ok], { discountPercent: -1 })],
      ['discount > 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
      ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ];
    test.each(cases)('%s', (_n, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
