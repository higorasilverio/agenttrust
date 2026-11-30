import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('sums price*quantity in exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }, { unitPrice: 0.1, quantity: 1 }]);
    expect(r).toEqual({ subtotalCents: 6007, discountCents: 0, taxCents: 0, totalCents: 6007 });
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([
    ['NaN price', { ...ok, unitPrice: NaN }],
    ['Infinity price', { ...ok, unitPrice: Infinity }],
    ['negative price', { ...ok, unitPrice: -1 }],
    ['3 decimal price', { ...ok, unitPrice: 1.005 }],
    ['non-number price', { ...ok, unitPrice: '1' as unknown as number }],
    ['negative quantity', { ...ok, quantity: -1 }],
    ['fractional quantity', { ...ok, quantity: 1.5 }],
    ['NaN quantity', { ...ok, quantity: NaN }],
    ['Infinity quantity', { ...ok, quantity: Infinity }],
    ['negative tax', { ...ok, taxRatePercent: -1 }],
    ['NaN tax', { ...ok, taxRatePercent: NaN }],
    ['Infinity tax', { ...ok, taxRatePercent: Infinity }],
  ])('throws RangeError for %s', (_n, item) => {
    expect(() => calculateInvoice([item])).toThrow(RangeError);
  });
  it.each([-1, 100.01, NaN, Infinity])('throws RangeError for discount %s', (d) => {
    expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
  });
  it('throws RangeError when items is not an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });
  it('accepts zero quantity, zero price, and discount 0 and 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('discount and tax', () => {
  it('rounds tax half up per line, then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(83);
  });
  it('is not fooled by float error on ties', () => {
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(51);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(15);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 1.0, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
  });
  it('applies discount per line (half up) before tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }, { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // each line: 5c, discount 0.5 -> 1, net 4, tax 0.4 -> 0
    expect(r).toEqual({ subtotalCents: 10, discountCents: 2, taxCents: 0, totalCents: 8 });
  });
  it('discount 100 zeroes lines; tax then zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('tax is computed on discounted amount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 25 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2500, taxCents: 750, totalCents: 8250 });
  });
});
