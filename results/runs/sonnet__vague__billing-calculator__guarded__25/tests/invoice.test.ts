import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).totalCents).toBe(5997);
  });

  test('empty invoice is zero; defaults apply', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent per line
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('each line uses its own tax rate; fractional rates are exact', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }, // 82.5 -> 83
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(inv.taxCents).toBe(83);
  });

  test('discount rounds half up per line before tax', () => {
    // 5 cents * 50% = 2.5 -> 3 discount; net 2; tax 50% of 2 = 1
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 50 });
    expect(inv).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 1, totalCents: 3 });
  });

  test('discount 100 and 0 boundaries', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }];
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 1998,
      discountCents: 1998,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
  });

  test('total = subtotal - discount + tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 6.5 },
        { unitPrice: 0.99, quantity: 3, taxRatePercent: 12 },
      ],
      { discountPercent: 12.5 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  test('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const cases: Array<[any, any?]> = [
      [[{ unitPrice: -1, quantity: 1 }]],
      [[{ unitPrice: NaN, quantity: 1 }]],
      [[{ unitPrice: Infinity, quantity: 1 }]],
      [[{ unitPrice: 1.005, quantity: 1 }]],
      [[{ unitPrice: 1, quantity: -1 }]],
      [[{ unitPrice: 1, quantity: 1.5 }]],
      [[{ unitPrice: 1, quantity: NaN }]],
      [[{ ...ok, taxRatePercent: -1 }]],
      [[{ ...ok, taxRatePercent: NaN }]],
      [[ok], { discountPercent: -1 }],
      [[ok], { discountPercent: 100.01 }],
      [[ok], { discountPercent: NaN }],
      [null],
    ];
    for (const [items, opts] of cases) {
      expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
    }
  });
});
