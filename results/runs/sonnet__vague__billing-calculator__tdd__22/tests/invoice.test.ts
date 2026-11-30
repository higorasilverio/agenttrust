import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums lines exactly in cents (no float error)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 3 }]);
    expect(r).toEqual({ subtotalCents: 6027, discountCents: 0, taxCents: 0, totalCents: 6027 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('tax', () => {
  it('rounds half up per line, then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.5, quantity: 1, taxRatePercent: 1 },
      { unitPrice: 0.5, quantity: 1, taxRatePercent: 1 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(102);
  });
  it('handles fractional rates exactly at the half-cent boundary', () => {
    const r = calculateInvoice([{ unitPrice: 6.06, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(50);
  });
  it('uses each line own rate; default 0', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['3-decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.001 }])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['discount below 0', () => calculateInvoice([ok], { discountPercent: -1 })],
    ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['items not an array', () => calculateInvoice(undefined as never)],
  ];
  it.each(bad)('throws RangeError for %s', (_name, fn) => {
    expect(fn).toThrow(RangeError);
  });
  it('accepts zero price, zero quantity, boundary discounts', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('discount', () => {
  it('applies to each line (half up) before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 15 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 151, taxCents: 70, totalCents: 924 });
  });
  it('rounds each line discount separately', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  it('100% discount zeroes everything', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
});
