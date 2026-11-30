import { describe, it, expect } from 'vitest';
import { calculateInvoice as c } from '../src/index';

const bad = (items: any, opts?: any) => () => c(items, opts);

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(c([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line, no tax/discount', () => {
    expect(c([{ unitPrice: 19.99, quantity: 3 }])).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });
  it('float-prone prices are exact', () => {
    expect(c([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 0.2, quantity: 1 }]).subtotalCents).toBe(50);
    expect(c([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(c([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
  it('quantity 0 is allowed and yields zero', () => {
    expect(c([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('total = subtotal - discount + tax', () => {
    const r = c([{ unitPrice: 10.01, quantity: 7, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
    expect(c([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    expect(c([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 49 }]).taxCents).toBe(0);
  });
  it('tax is rounded per line then summed', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(c([line, line, line]).taxCents).toBe(3);
  });
  it('discount applied to each line before tax', () => {
    const r = c([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('discount rounded per line and summed', () => {
    const l = { unitPrice: 0.3, quantity: 1 };
    expect(c([l, l, l], { discountPercent: 15 }).discountCents).toBe(15);
  });
  it('each line uses its own tax rate', () => {
    const r = c([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('100% discount gives zero tax and zero total', () => {
    const r = c([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('fractional percent rates are exact', () => {
    expect(c([{ unitPrice: 33.33, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(250);
  });
  it('results are integers', () => {
    const r = c([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 8.875 }], { discountPercent: 3.3 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('invalid input throws RangeError', () => {
  it.each([
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }]],
    ['string price', [{ unitPrice: '1', quantity: 1 }]],
    ['missing price', [{ quantity: 1 }]],
    ['negative qty', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional qty', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN qty', [{ unitPrice: 1, quantity: NaN }]],
    ['Infinity qty', [{ unitPrice: 1, quantity: Infinity }]],
    ['missing qty', [{ unitPrice: 1 }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['null item', [null]],
    ['items not array', 'abc'],
    ['items undefined', undefined],
  ])('%s', (_n, items) => {
    expect(bad(items)).toThrow(RangeError);
  });
  it.each([-1, 100.01, 101, NaN, Infinity, '10' as any])('discount %s', (d) => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: d })).toThrow(RangeError);
  });
  it('discount 0 and 100 are valid', () => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
  it('invalid line after valid lines still throws', () => {
    expect(bad([{ unitPrice: 1, quantity: 1 }, { unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });
  it('null options throws RangeError', () => {
    expect(bad([], null)).toThrow(RangeError);
  });
});

describe('limits', () => {
  it('result beyond safe integer range throws RangeError', () => {
    expect(bad([{ unitPrice: 1e13, quantity: 1e6 }])).toThrow(RangeError);
  });
  it('large but safe amounts are exact', () => {
    expect(c([{ unitPrice: 1000000, quantity: 1000000 }]).subtotalCents).toBe(1e14);
  });
  it('many lines sum exactly', () => {
    const items = Array.from({ length: 10000 }, () => ({ unitPrice: 0.07, quantity: 1, taxRatePercent: 10 }));
    expect(c(items)).toMatchObject({ subtotalCents: 70000, taxCents: 10000 });
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    c(items, { discountPercent: 5 });
    expect(items).toEqual(copy);
  });
  it('is deterministic', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    expect(c(items)).toEqual(c(items));
  });
});
