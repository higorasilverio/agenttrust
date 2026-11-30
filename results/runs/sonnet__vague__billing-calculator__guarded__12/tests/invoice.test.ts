import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 0.05 * 10% = 0.5 cent -> rounds to 1 on each line
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(12);
  });

  test('fractional tax rate', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });

  test('discount applied per line before tax, rounded half up', () => {
    // 105 cents at 50% off -> 52.5 -> 53 cents; discount 52
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r.subtotalCents).toBe(105);
    expect(r.discountCents).toBe(52);
    expect(r.taxCents).toBe(5); // 53 * 10% = 5.3
    expect(r.totalCents).toBe(105 - 52 + 5);
  });

  test('100% and 0% discount', () => {
    const full = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(full).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).discountCents).toBe(0);
  });

  test('zero quantity allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const cases: [string, () => unknown][] = [
      ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
      ['3 decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
      ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
      ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
      ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
      ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
      ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
      ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
      ['discount below 0', () => calculateInvoice([ok], { discountPercent: -1 })],
      ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
      ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
      ['items not an array', () => calculateInvoice(null as never)],
    ];
    test.each(cases)('%s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
