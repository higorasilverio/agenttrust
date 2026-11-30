import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums lines in exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty list is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount', () => {
  it('rounds half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 0, totalCents: 904 });
  });
  it('rounds each line separately', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(2);
  });
  it('100% discount zeroes the invoice', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['items not an array', () => calculateInvoice(undefined as never)],
    ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['3 decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['discount below 0', () => calculateInvoice([ok], { discountPercent: -1 })],
    ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['overflowing amount', () => calculateInvoice([{ unitPrice: 1e12, quantity: 1e12 }])],
  ];
  it.each(bad)('throws RangeError: %s', (_name, fn) => {
    expect(fn).toThrow(RangeError);
  });
  it('accepts boundary values', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('tax', () => {
  it('applies to discounted line, rounded half up', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 75, totalCents: 979 });
  });
  it('rounds per line, not on the sum', () => {
    const r = calculateInvoice([
      { unitPrice: 2, quantity: 1, taxRatePercent: 1.25 },
      { unitPrice: 2, quantity: 1, taxRatePercent: 1.25 },
    ]);
    expect(r.taxCents).toBe(6);
  });
  it('uses each line own rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
  });
  it('rounds exact halves up', () => {
    const r = calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(15);
  });
});
