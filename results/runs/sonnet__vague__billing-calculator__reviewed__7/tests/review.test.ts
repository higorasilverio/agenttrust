import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('prices in dollars become exact cents', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('tax rate is per line', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(2100);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc([{ unitPrice: 33.33, quantity: 7, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line, then sums', () => {
    // 0.10 * 5% = 0.5 cent -> 1 cent each; two lines -> 2
    const r = calc([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('tax just below half rounds down', () => {
    expect(calc([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0); // 0.45
  });
  it('discounted line amount rounds half up (net 4.5 cents -> 5)', () => {
    // 0.05 with 10% discount = 4.5 cents net -> 5
    const r = calc([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.totalCents).toBe(5);
    expect(r.discountCents).toBe(0);
  });
  it('discount applied before tax', () => {
    const r = calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount gives zero total', () => {
    const r = calc([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 9 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
  it('fractional tax rate 8.25%', () => {
    expect(calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83); // 82.5
  });
});

describe('invalid input throws RangeError', () => {
  const bad = (items: any, opts?: any) => () => calc(items, opts);
  it.each([
    ['NaN price', { unitPrice: NaN, quantity: 1 }],
    ['Infinity price', { unitPrice: Infinity, quantity: 1 }],
    ['negative price', { unitPrice: -1, quantity: 1 }],
    ['negative fractional price -0.5', { unitPrice: -0.5, quantity: 1 }],
    ['negative price -0.05', { unitPrice: -0.05, quantity: 1 }],
    ['3 decimal price', { unitPrice: 1.005, quantity: 1 }],
    ['string price', { unitPrice: '1', quantity: 1 }],
    ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
    ['negative quantity', { unitPrice: 1, quantity: -1 }],
    ['NaN quantity', { unitPrice: 1, quantity: NaN }],
    ['missing quantity', { unitPrice: 1 }],
    ['negative tax', { unitPrice: 1, quantity: 1, taxRatePercent: -5 }],
    ['negative fractional tax', { unitPrice: 1, quantity: 1, taxRatePercent: -0.5 }],
    ['NaN tax', { unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ['null item', null],
  ])('%s', (_n, item) => {
    expect(bad([item])).toThrow(RangeError);
  });
  it.each([-1, -0.5, 100.01, NaN, Infinity])('discount %s', (d) => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: d })).toThrow(RangeError);
  });
  it('non-array items', () => {
    expect(bad(undefined)).toThrow(RangeError);
  });
  it('result too large for exact integer cents', () => {
    expect(bad([{ unitPrice: 9e13, quantity: 1e6 }])).toThrow(RangeError);
  });
  it('does not accept unsafe quantity', () => {
    expect(bad([{ unitPrice: 1, quantity: 2 ** 60 }])).toThrow(RangeError);
  });
});

describe('edge', () => {
  it('quantity 0 is allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('discount 0 and 100 boundaries accepted', () => {
    expect(() => calc([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calc([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
  it('large but valid amounts are exact', () => {
    expect(calc([{ unitPrice: 1e9 + 0.01, quantity: 1000 }]).subtotalCents).toBe(100000000001000);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    calc(items, { discountPercent: 10 });
    expect(items).toEqual([{ unitPrice: 1, quantity: 1 }]);
  });
});
