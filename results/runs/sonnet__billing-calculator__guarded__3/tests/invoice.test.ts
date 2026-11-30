import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('rule 1: exact cents, no float error', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).totalCents).toBe(330);
  });
  test('rule 2: subtotal = price x quantity', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }]).subtotalCents).toBe(1000);
  });
  test('rule 3: discount rounds half up; default 0', () => {
    // 4.50 * 5% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(23);
    // 4.49 * 5% = 22.45 -> 22
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }]).discountCents).toBe(0);
  });
  test('rule 4: tax on discounted amount, half up; default 0', () => {
    // 0.10 * 8.25% = 0.825 -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(1);
    // 0.06 * 8.25% = 0.495 -> 0
    expect(calculateInvoice([{ unitPrice: 0.06, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(0);
    // (1000 - 100) * 10% = 90
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }).taxCents,
    ).toBe(90);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
  test('rule 5: rounding per line, sums not re-rounded', () => {
    // each line tax 0.5 -> 1; sum 3 (not round(1.5) = 2)
    const items = Array.from({ length: 3 }, () => ({ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
    const d = calculateInvoice(
      Array.from({ length: 3 }, () => ({ unitPrice: 0.05, quantity: 1 })),
      { discountPercent: 10 },
    );
    expect(d.discountCents).toBe(3);
  });
  test('rule 6: total', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r.subtotalCents).toBe(20000);
    expect(r.discountCents).toBe(2500);
    expect(r.taxCents).toBe(1444); // 17500 * 8.25% = 1443.75
    expect(r.totalCents).toBe(20000 - 2500 + 1444);
  });
  test('rule 7: two-decimal percents', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 33.33 }).discountCents).toBe(3333);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(825);
  });
  test('rule 8: empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  test('rule 9: RangeErrors', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    for (const unitPrice of [-1, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, unitPrice }])).toThrow(RangeError);
    }
    for (const quantity of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, quantity }])).toThrow(RangeError);
    }
    for (const taxRatePercent of [-1, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, taxRatePercent }])).toThrow(RangeError);
    }
    for (const discountPercent of [-1, 100.01, NaN, Infinity]) {
      expect(() => calculateInvoice([ok], { discountPercent })).toThrow(RangeError);
    }
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 0, quantity: 1 }]).totalCents).toBe(0);
  });
  test('rule 10: input not mutated', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 10 };
    const copyItems = structuredClone(items);
    const copyOpts = structuredClone(opts);
    Object.freeze(items[0]);
    Object.freeze(items);
    Object.freeze(opts);
    calculateInvoice(items, opts);
    expect(items).toEqual(copyItems);
    expect(opts).toEqual(copyOpts);
  });
});
