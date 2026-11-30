import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };

describe('spec rules', () => {
  test('R1 exact cents, no float error', () => {
    const r = calculateInvoice([
      { unitPrice: 19.99, quantity: 1 },
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 1.15, quantity: 1 },
    ]);
    expect(r.subtotalCents).toBe(1999 + 30 + 115);
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });

  test('R2 subtotal = price x quantity', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('R3 discount half up, default 0', () => {
    // 150c * 15% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 1.5, quantity: 1 }], { discountPercent: 15 }).discountCents).toBe(23);
    // 149c * 15% = 22.35 -> 22
    expect(calculateInvoice([{ unitPrice: 1.49, quantity: 1 }], { discountPercent: 15 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).discountCents).toBe(0);
  });

  test('R4 tax on discounted amount, half up, default 0', () => {
    // 1000 - 100 = 900; 900 * 8.25% = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(74);
    // 10c * 5% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }]).taxCents).toBe(0);
  });

  test('R5 rounding per line, sums not rerounded', () => {
    // each line tax 0.5 -> 1; sum 3 (not round(1.5) = 2)
    const items = Array.from({ length: 3 }, () => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
    const d = Array.from({ length: 3 }, () => ({ unitPrice: 0.1, quantity: 1 }));
    expect(calculateInvoice(d, { discountPercent: 5 }).discountCents).toBe(3);
  });

  test('R6 total formula', () => {
    const r = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  test('R7 two-decimal percents', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(825);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 0.07 }).discountCents).toBe(7);
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 1.1 }]).taxCents).toBe(110);
  });

  test('R8 no items', () => {
    expect(calculateInvoice([])).toEqual(zero);
    expect(calculateInvoice([], { discountPercent: 50 })).toEqual(zero);
  });

  test('R9 RangeErrors', () => {
    const bad = (u: number, q = 1, t?: number, d?: number) => () =>
      calculateInvoice([{ unitPrice: u, quantity: q, taxRatePercent: t }], { discountPercent: d });
    expect(bad(-1)).toThrow(RangeError);
    expect(bad(NaN)).toThrow(RangeError);
    expect(bad(Infinity)).toThrow(RangeError);
    expect(bad(1, 0)).toThrow(RangeError);
    expect(bad(1, -2)).toThrow(RangeError);
    expect(bad(1, 1.5)).toThrow(RangeError);
    expect(bad(1, NaN)).toThrow(RangeError);
    expect(bad(1, 1, -1)).toThrow(RangeError);
    expect(bad(1, 1, NaN)).toThrow(RangeError);
    expect(bad(1, 1, Infinity)).toThrow(RangeError);
    expect(bad(1, 1, 0, -0.01)).toThrow(RangeError);
    expect(bad(1, 1, 0, 100.01)).toThrow(RangeError);
    expect(bad(1, 1, 0, NaN)).toThrow(RangeError);
    expect(bad(1, 1, 0, Infinity)).toThrow(RangeError);
    expect(bad(0, 1, 0, 100)).not.toThrow();
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  test('R10 input not mutated', () => {
    const items = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 10 };
    const si = JSON.stringify(items);
    const so = JSON.stringify(opts);
    calculateInvoice(items, opts);
    expect(JSON.stringify(items)).toBe(si);
    expect(JSON.stringify(opts)).toBe(so);
  });
});
