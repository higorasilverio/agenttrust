import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };

describe('SPEC rules', () => {
  test('R1 exact cents for floating-point-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]).subtotalCents).toBe(1999);
    expect(calculateInvoice([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
  test('R2 subtotal = price cents x quantity', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  test('R3 discount rounds half up, default 0', () => {
    // 450c * 5% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(23);
    // 449c * 5% = 22.45 -> 22
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }]).discountCents).toBe(0);
  });
  test('R4 tax on discounted amount rounds half up, default 0', () => {
    // 1000 - 100 = 900; 900 * 8.25% = 74.25 -> 74
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 }).taxCents,
    ).toBe(74);
    // 10c * 5% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }]).taxCents).toBe(0);
  });
  test('R5 rounding per line, sums not rounded again', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([line, line, line]).taxCents).toBe(3);
    const plain = { unitPrice: 0.1, quantity: 1 };
    expect(calculateInvoice([plain, plain, plain], { discountPercent: 5 }).discountCents).toBe(3);
  });
  test('R6 total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    // 9999 * 12.5% = 1249.875 -> 1250; 8749 * 8.25% = 721.8 -> 722
    expect(r).toEqual({ subtotalCents: 9999, discountCents: 1250, taxCents: 722, totalCents: 9471 });
  });
  test('R7 two-decimal percents', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(825);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 0.07 }).discountCents).toBe(7);
  });
  test('R8 no items', () => {
    expect(calculateInvoice([])).toEqual(zero);
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual(zero);
  });
  test('R9 RangeError cases', () => {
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
  test('R10 input not mutated', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }];
    const opts = { discountPercent: 5 };
    const copy = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(copy);
  });
});
