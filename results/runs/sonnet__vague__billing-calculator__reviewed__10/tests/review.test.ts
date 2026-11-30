import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const calc = (items: any, options?: any) => calculateInvoice(items, options);

describe('basic', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('dollars to exact cents (19.99 x 3)', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('float-trap prices are exact (0.29 x 100, 1.15 x 100)', () => {
    expect(calc([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calc([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('tax and discount default to 0', () => {
    const r = calc([{ unitPrice: 10, quantity: 1 }]);
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 0, totalCents: 1000 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
});

describe('rounding', () => {
  it('tax rounds half up per line (0.825c -> 1c), then lines are added', () => {
    const items = Array(3).fill({ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 });
    expect(calc(items).taxCents).toBe(3);
  });
  it('tax exactly half rounds up (0.5c -> 1c)', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('tax just under half rounds down', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('each line has its own tax rate', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('discount applied before tax', () => {
    const r = calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r.taxCents).toBe(500);
    expect(r.totalCents).toBe(5500);
  });
  it('discounted line rounds half up to the cent (5c at 50% off -> 3c)', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(3);
  });
  it('discounted line rounds half up before tax (net 2.5c, tax 100% -> 3c)', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 100 }], { discountPercent: 50 });
    expect(r.taxCents).toBe(3);
  });
  it('100% discount gives zero total and zero tax', () => {
    const r = calc([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 8 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2468, discountCents: 2468, taxCents: 0, totalCents: 0 });
  });
  it('invariant total = subtotal - discount + tax over many lines', () => {
    const items = [1.01, 2.03, 3.07, 0.99].map((p, i) => ({ unitPrice: p, quantity: i + 1, taxRatePercent: 7.5 }));
    const r = calc(items, { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['items not array', () => calc(null)],
    ['items undefined', () => calc(undefined)],
    ['null item', () => calc([null])],
    ['negative price', () => calc([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calc([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calc([{ ...ok, unitPrice: Infinity }])],
    ['string price', () => calc([{ ...ok, unitPrice: '1' }])],
    ['missing price', () => calc([{ quantity: 1 }])],
    ['3 decimal price', () => calc([{ ...ok, unitPrice: 1.005 }])],
    ['negative quantity', () => calc([{ ...ok, quantity: -1 }])],
    ['NaN quantity', () => calc([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => calc([{ unitPrice: 1 }])],
    ['fractional quantity', () => calc([{ ...ok, quantity: 1.5 }])],
    ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
    ['negative discount', () => calc([ok], { discountPercent: -1 })],
    ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calc([ok], { discountPercent: NaN })],
    ['null options', () => calc([ok], null)],
    ['unsafe-integer result', () => calc([{ unitPrice: 1e15, quantity: 1e15 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('zero quantity and zero price are valid', () => {
    expect(calc([{ unitPrice: 0, quantity: 5 }, { unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('limits', () => {
  it('large but safe amounts stay exact', () => {
    expect(calc([{ unitPrice: 9999999999.99, quantity: 1 }]).subtotalCents).toBe(999999999999);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.stringify(items);
    calc(items, { discountPercent: 10 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});
