import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums lines exactly in cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([
    ['negative price', [{ ...ok, unitPrice: -1 }], {}],
    ['NaN price', [{ ...ok, unitPrice: NaN }], {}],
    ['Infinity price', [{ ...ok, unitPrice: Infinity }], {}],
    ['3-decimal price', [{ ...ok, unitPrice: 1.234 }], {}],
    ['negative quantity', [{ ...ok, quantity: -1 }], {}],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }], {}],
    ['NaN quantity', [{ ...ok, quantity: NaN }], {}],
    ['negative tax', [{ ...ok, taxRatePercent: -1 }], {}],
    ['NaN tax', [{ ...ok, taxRatePercent: NaN }], {}],
    ['discount below 0', [ok], { discountPercent: -1 }],
    ['discount above 100', [ok], { discountPercent: 100.01 }],
    ['NaN discount', [ok], { discountPercent: NaN }],
    ['overflow', [{ unitPrice: 1e15, quantity: 1e15 }], {}],
  ])('throws RangeError for %s', (_n, items, opts) => {
    expect(() => calculateInvoice(items as any, opts)).toThrow(RangeError);
  });
  it('accepts boundary discounts 0 and 100', () => {
    expect(() => calculateInvoice([ok], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('discount and tax', () => {
  it('rounds the discount half up on each line', () => {
    // 5 cents * 10% = 0.5 -> 1
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });
  it('applies tax to the discounted line, rounded half up', () => {
    // 10.00 - 10% = 9.00; 9.00 * 8.25% = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds tax half up (2.5 -> 3)', () => {
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(3);
  });
  it('rounds each line separately then sums', () => {
    // each line: 0.10 * 5% = 0.5 -> 1; two lines -> 2
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
  });
  it('is exact where floats fail', () => {
    // 29 * 50% = 14.5 -> 15 ; 345 * 8.25% = 28.4625 -> 28
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(15);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3, taxRatePercent: 8.25 }]).taxCents).toBe(28);
    // 1.005-style: 201 * 12.5% = 25.125 ; 4 * 12.5% = 0.5 -> 1
    expect(calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 12.5 }]).taxCents).toBe(1);
  });
  it('100% discount zeroes the line', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
});
