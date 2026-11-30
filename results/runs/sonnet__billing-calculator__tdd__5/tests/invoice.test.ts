import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('empty and subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes subtotal exactly in cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
});

describe('discount', () => {
  it('applies a percent discount per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 200, taxCents: 0, totalCents: 1800 });
  });
  it('rounds half up', () => {
    // 45 cents * 50% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(23);
    // 149 cents * 15% = 22.35 -> 22
    expect(calculateInvoice([{ unitPrice: 1.49, quantity: 1 }], { discountPercent: 15 }).discountCents).toBe(22);
  });
  it('rounds per line and sums the rounded values', () => {
    const items = [{ unitPrice: 0.45, quantity: 1 }, { unitPrice: 0.45, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 50 }).discountCents).toBe(46);
  });
  it('handles fractional percents exactly', () => {
    // 1000 * 8.25% = 82.5 -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(83);
    // 100 * 14.5% = 14.5 -> 15
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 14.5 }).discountCents).toBe(15);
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
  it.each([-1, 100.01, NaN, Infinity, -Infinity])('rejects discountPercent %s', (discountPercent) => {
    expect(() => calculateInvoice([ok], { discountPercent })).toThrow(RangeError);
  });
  it('accepts boundary discounts 0 and 100', () => {
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 0 }).totalCents).toBe(100);
  });
  it('validates discountPercent even with no items', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    Object.freeze(items[0]);
    Object.freeze(items);
    Object.freeze(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });
});

describe('tax', () => {
  it('taxes the discounted line amount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 1000, taxCents: 100, totalCents: 1100 });
  });
  it('rounds tax half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
    const two = [
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ];
    const r = calculateInvoice(two);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('supports different rates per line', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 5 }, { unitPrice: 1, quantity: 1 }]);
    expect(r.taxCents).toBe(5);
  });
});
