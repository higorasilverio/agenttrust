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

describe('discount', () => {
  it('applies discount percent per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 0, totalCents: 900 });
  });
  it('rounds half up', () => {
    expect(calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(23);
    expect(calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(22);
  });
  it('rounds per line and sums without re-rounding', () => {
    const items = [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 10 }).discountCents).toBe(2);
  });
  it('handles fractional percents exactly', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(83);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1 }], { discountPercent: 1.15 }).discountCents).toBe(0);
  });
});

describe('tax', () => {
  it('taxes the discounted line amount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds half up per line', () => {
    const items = [{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }, { unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 5 };
    const copy = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(copy);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([
    [{ ...ok, unitPrice: -1 }],
    [{ ...ok, unitPrice: NaN }],
    [{ ...ok, unitPrice: Infinity }],
    [{ ...ok, quantity: 0 }],
    [{ ...ok, quantity: -2 }],
    [{ ...ok, quantity: 1.5 }],
    [{ ...ok, quantity: NaN }],
    [{ ...ok, taxRatePercent: -1 }],
    [{ ...ok, taxRatePercent: Infinity }],
  ])('rejects bad item %j', (item) => {
    expect(() => calculateInvoice([item])).toThrow(RangeError);
  });
  it.each([-1, 100.01, NaN, Infinity])('rejects discountPercent %s', (d) => {
    expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
  });
  it('accepts discount boundaries 0 and 100', () => {
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 0 }).totalCents).toBe(100);
  });
  it('rejects a bad item among good ones', () => {
    expect(() => calculateInvoice([ok, { ...ok, quantity: 0 }])).toThrow(RangeError);
  });
});
