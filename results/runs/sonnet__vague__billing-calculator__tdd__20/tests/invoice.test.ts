import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums price * quantity in exact cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('discount', () => {
  it('applies discount per line, rounding half up', () => {
    // 105 cents * 50% = 52.5 -> net rounds to 53, discount 52
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 105, discountCents: 52, taxCents: 0, totalCents: 53 });
  });
  it('rounds each line separately', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.totalCents).toBe(6);
    expect(r.discountCents).toBe(4);
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
});

describe('tax', () => {
  it('taxes the discounted line, rounding half up', () => {
    // 1000 - 10% = 900; 8.25% of 900 = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds tax per line before adding', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 1, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(122);
  });
  it('is exact where floating point is not', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 15 }]).taxCents).toBe(17);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(4);
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(51);
    expect(calculateInvoice([{ unitPrice: 1.45, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(15);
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
    ['Infinity tax', () => calculateInvoice([{ ...ok, taxRatePercent: Infinity }])],
    ['discount below 0', () => calculateInvoice([ok], { discountPercent: -1 })],
    ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['non-array items', () => calculateInvoice(null as never)],
    ['non-safe-integer result', () => calculateInvoice([{ unitPrice: 1e15, quantity: 1e15 }])],
  ];
  it.each(bad)('throws RangeError for %s', (_name, fn) => {
    expect(fn).toThrow(RangeError);
  });
  it('accepts boundary values', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0, taxRatePercent: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});
