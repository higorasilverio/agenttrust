import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('spec rules', () => {
  test('R1 exact cents, no float errors', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });
  test('R2 subtotal = price x quantity', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }]).subtotalCents).toBe(1000);
  });
  test('R3 discount rounds half up; default 0', () => {
    expect(calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(23);
    expect(calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 2.25, quantity: 1 }]).discountCents).toBe(0);
  });
  test('R4 tax on discounted amount, rounds half up; default 0', () => {
    // 1000 - 100 = 900; 8.25% = 74.25 -> 74
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 }).taxCents,
    ).toBe(74);
    // 1000 * 8.25% = 82.5 -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
  test('R5 rounding per line, sums not rounded again', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }; // 0.5 -> 1 each
    expect(calculateInvoice([line, line, line]).taxCents).toBe(3);
    const d = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    }); // 2.5 -> 3 each
    expect(d.discountCents).toBe(6);
  });
  test('R6 total', () => {
    const inv = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(inv.totalCents).toBe(9900);
  });
  test('R7 two-decimal percents are exact', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(825);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 0.29 }]).taxCents).toBe(29);
  });
  test('R8 empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  test('R9 RangeErrors', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    for (const bad of [-1, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, unitPrice: bad }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ ...ok, taxRatePercent: bad }])).toThrow(RangeError);
    }
    for (const q of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => calculateInvoice([{ ...ok, quantity: q }])).toThrow(RangeError);
    }
    for (const d of [-1, 100.01, NaN, Infinity]) {
      expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
    }
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
  });
  test('R10 input not mutated', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 5 };
    const before = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(before);
  });
});
