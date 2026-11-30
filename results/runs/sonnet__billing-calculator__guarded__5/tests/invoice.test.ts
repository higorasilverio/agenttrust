import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('rule 1: exact cents for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });

  test('rule 2: subtotal = cents x quantity', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  test('rule 3: discount rounds half up, default 0', () => {
    // 450 * 5% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(23);
    // 449 * 5% = 22.45 -> 22
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }]).discountCents).toBe(0);
  });

  test('rule 4: tax on discounted amount rounds half up, default 0', () => {
    // 10 cents * 5% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    // 9 cents * 5% = 0.45 -> 0
    expect(calculateInvoice([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0);
    // 1000 - 50 = 950; 950 * 10% = 95
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 5 });
    expect(r.taxCents).toBe(95);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });

  test('rule 5: rounding is per line, sums are not rounded again', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2); // each 0.5 -> 1, not round(1.0)
    const d = calculateInvoice(
      [
        { unitPrice: 0.1, quantity: 1 },
        { unitPrice: 0.1, quantity: 1 },
      ],
      { discountPercent: 5 },
    );
    expect(d.discountCents).toBe(2);
  });

  test('rule 6: total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(r).toEqual({ subtotalCents: 9999, discountCents: 1250, taxCents: 722, totalCents: 9471 });
  });

  test('rule 7: percents with 2 decimals are exact', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(825);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 0.29 }).discountCents).toBe(29);
  });

  test('rule 8: no items gives zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('rule 9: throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, unitPrice: bad }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ ...ok, taxRatePercent: bad }])).toThrow(RangeError);
    }
    for (const q of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, quantity: q }])).toThrow(RangeError);
    }
    for (const d of [-0.01, 100.01, NaN, Infinity, -Infinity]) {
      expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
    }
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 0, quantity: 1 }]).totalCents).toBe(0);
  });

  test('rule 10: input is not mutated', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }];
    const opts = { discountPercent: 3 };
    const ic = structuredClone(items);
    const oc = structuredClone(opts);
    calculateInvoice(items, opts);
    expect(items).toEqual(ic);
    expect(opts).toEqual(oc);
  });
});
