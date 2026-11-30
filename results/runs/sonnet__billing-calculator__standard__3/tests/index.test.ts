import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('empty', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('exact cents for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
  });
  it('rounds half up on discount', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(23);
    expect(calculateInvoice([{ unitPrice: 4.49, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(22);
  });
  it('rounds half up on tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('tax applies after discount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
  it('rounds per line, not on sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(12);
  });
  it('100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
  it('throws RangeError on bad input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ ...ok, unitPrice: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: NaN }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, unitPrice: Infinity }])).toThrow(RangeError);
    for (const q of [0, -1, 1.5, NaN]) expect(() => calculateInvoice([{ ...ok, quantity: q }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: Infinity }])).toThrow(RangeError);
    for (const d of [-1, 100.01, NaN, Infinity]) {
      expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
    }
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 2.5, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 10 };
    const copy = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(copy);
  });
});
