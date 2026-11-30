import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents despite float representation', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).totalCents).toBe(5997);
  });
  it('applies tax per line with its own rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
    expect(r.totalCents).toBe(3150);
  });
  it('rounds tax half up on each line, then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2); // 0.5c -> 1c each
  });
  it('rounds down below half', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('applies discount before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('discount is applied per line with half-up rounding', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  it('discount 100 makes everything free', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 8 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
  it('accepts realistic tax rates with 3 decimals (e.g. 8.875)', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.875 }]);
    expect(r.taxCents).toBe(888);
  });
  it('accepts fractional discount like 12.5', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });
  it('quantity multiplies', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }]).subtotalCents).toBe(1000);
  });
  it.each([
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }], {}],
    ['3-decimal price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['negative discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }],
    ['NaN discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
    ['string price', [{ unitPrice: '1' as any, quantity: 1 }], {}],
    ['null item', [null as any], {}],
    ['non-array items', 'x' as any, {}],
    ['huge amount overflow', [{ unitPrice: 1e13, quantity: 1e9 }], {}],
  ])('throws RangeError on %s', (_n, items, opts) => {
    expect(() => calculateInvoice(items as any, opts as any)).toThrow(RangeError);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.stringify(items);
    calculateInvoice(items, { discountPercent: 5 });
    expect(JSON.stringify(items)).toBe(copy);
  });
  it('total = subtotal - discount + tax, all integers', () => {
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 7.25 }], { discountPercent: 15 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});
