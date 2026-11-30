import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes exact subtotal in cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([-0.01, NaN, Infinity, -Infinity])('rejects unitPrice %s', (unitPrice) => {
    expect(() => calculateInvoice([{ ...ok, unitPrice }])).toThrow(RangeError);
  });
  it.each([0, -1, 1.5, NaN, Infinity])('rejects quantity %s', (quantity) => {
    expect(() => calculateInvoice([{ ...ok, quantity }])).toThrow(RangeError);
  });
  it.each([-1, NaN, Infinity, -Infinity])('rejects taxRatePercent %s', (taxRatePercent) => {
    expect(() => calculateInvoice([{ ...ok, taxRatePercent }])).toThrow(RangeError);
  });
  it.each([-1, 100.01, 101, NaN, Infinity, -Infinity])('rejects discountPercent %s', (discountPercent) => {
    expect(() => calculateInvoice([ok], { discountPercent })).toThrow(RangeError);
  });
  it('validates even when there are other valid lines', () => {
    expect(() => calculateInvoice([ok, { ...ok, quantity: 0 }])).toThrow(RangeError);
  });
  it('rejects invalid discountPercent even with no items', () => {
    expect(() => calculateInvoice([], { discountPercent: 150 })).toThrow(RangeError);
  });
  it('accepts boundary values', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 1, taxRatePercent: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('immutability', () => {
  it('does not change the input', () => {
    const items = Object.freeze([Object.freeze({ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 })]) as any;
    const options = Object.freeze({ discountPercent: 10 });
    const before = JSON.stringify([items, options]);
    calculateInvoice(items, options);
    expect(JSON.stringify([items, options])).toBe(before);
  });
});

describe('tax', () => {
  it('defaults to 0', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
  it('is computed on the discounted line amount, rounded half up', () => {
    // 10.00 - 10% = 900c; 900 * 8.25% = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(74);
    expect(r.totalCents).toBe(1000 - 100 + 74);
  });
  it('rounds half up', () => {
    // 10c * 5% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('rounds per line and sums', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('uses per-line rates', () => {
    const items = [
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(100);
  });
});

describe('discount', () => {
  it('rounds half up per line', () => {
    // 4.50 * 5% = 22.5 cents -> 23
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(23);
    expect(r.totalCents).toBe(450 - 23);
  });
  it('rounds down below half', () => {
    // 4.49 * 5% = 22.45 -> 22
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
  });
  it('sums per-line rounded values', () => {
    const items = [{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.1, quantity: 1 }];
    // each 10c * 5% = 0.5 -> 1; sum 2 (rounding the sum would give 1)
    expect(calculateInvoice(items, { discountPercent: 5 }).discountCents).toBe(2);
  });
  it('supports 2-decimal percents and 100%', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(825);
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});
