import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

const item = (unitPrice: number, quantity = 1, taxRatePercent?: number) => ({ unitPrice, quantity, taxRatePercent });

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([item(0.1, 3)]).totalCents).toBe(30);
    expect(calculateInvoice([item(19.99, 3)]).subtotalCents).toBe(5997);
    expect(calculateInvoice([item(1.15, 100)]).subtotalCents).toBe(11500);
  });

  test('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('per-line tax rounds half up, then lines are summed', () => {
    // 0.10 * 5% = 0.5c -> 1c per line; two lines -> 2c
    const r = calculateInvoice([item(0.1, 1, 5), item(0.1, 1, 5)]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('fractional tax rate 8.25%', () => {
    expect(calculateInvoice([item(10, 1, 8.25)]).taxCents).toBe(83);
  });

  test('rounding is half up at exactly .5 and down below', () => {
    expect(calculateInvoice([item(0.1, 1, 5)]).taxCents).toBe(1);
    expect(calculateInvoice([item(0.09, 1, 5)]).taxCents).toBe(0);
  });

  test('discount is applied and rounded per line', () => {
    const r = calculateInvoice([item(0.05), item(0.05)], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10, discountCents: 2, taxCents: 0, totalCents: 8 });
  });

  test('tax is computed on the discounted line with per-line rates', () => {
    const r = calculateInvoice([item(10, 1, 10), item(20, 1, 0)], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 3000, discountCents: 1500, taxCents: 50, totalCents: 1550 });
  });

  test('100% discount', () => {
    const r = calculateInvoice([item(9.99, 2, 7)], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('defaults: tax 0 and discount 0, zero quantity allowed', () => {
    expect(calculateInvoice([item(1)], {}).totalCents).toBe(100);
    expect(calculateInvoice([item(1)]).totalCents).toBe(100);
    expect(calculateInvoice([item(5, 0)]).totalCents).toBe(0);
  });

  test('invalid input throws RangeError', () => {
    const bad: Array<() => unknown> = [
      () => calculateInvoice([item(-1)]),
      () => calculateInvoice([item(NaN)]),
      () => calculateInvoice([item(Infinity)]),
      () => calculateInvoice([item(1.005)]),
      () => calculateInvoice([item(1, -1)]),
      () => calculateInvoice([item(1, 1.5)]),
      () => calculateInvoice([item(1, NaN)]),
      () => calculateInvoice([item(1, 1, -1)]),
      () => calculateInvoice([item(1, 1, NaN)]),
      () => calculateInvoice([item(1)], { discountPercent: -1 }),
      () => calculateInvoice([item(1)], { discountPercent: 100.01 }),
      () => calculateInvoice([item(1)], { discountPercent: NaN }),
      () => calculateInvoice(null as never),
    ];
    for (const fn of bad) expect(fn).toThrow(RangeError);
  });
});
