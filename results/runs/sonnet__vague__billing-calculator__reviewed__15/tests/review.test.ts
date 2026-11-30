import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const inv = (items: any, options?: any) => calculateInvoice(items, options);

describe('basic', () => {
  it('empty invoice is all zeros', () => {
    expect(inv([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line, no tax/discount', () => {
    expect(inv([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });
  it('float-prone prices are exact', () => {
    expect(inv([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
    expect(inv([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
    expect(inv([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
  it('total = subtotal - discount + tax', () => {
    const r = inv([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 500, taxCents: 50, totalCents: 550 });
  });
});

describe('rounding', () => {
  it('tax rounds half up per line', () => {
    expect(inv([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
    expect(inv([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(0);
  });
  it('tax is rounded per line, then summed', () => {
    const line = { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 };
    expect(inv([line, line, line]).taxCents).toBe(3);
    const low = { unitPrice: 0.04, quantity: 1, taxRatePercent: 10 };
    expect(inv([low, low, low]).taxCents).toBe(0);
  });
  it('each line uses its own tax rate', () => {
    const r = inv([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('fractional tax rate 8.25%', () => {
    expect(inv([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(165);
  });
  it('discount applied before tax', () => {
    const r = inv([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });
  it('discount rounds half up per line', () => {
    expect(inv([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(1);
    const l = { unitPrice: 0.05, quantity: 1 };
    expect(inv([l, l, l], { discountPercent: 10 }).discountCents).toBe(3);
  });
  it('tax computed on rounded discounted line', () => {
    const r = inv([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(6);
  });
  it('100% discount gives zero total', () => {
    const r = inv([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2468, discountCents: 2468, taxCents: 0, totalCents: 0 });
  });
  it('results are integers', () => {
    const r = inv([{ unitPrice: 9.99, quantity: 7, taxRatePercent: 7.77 }], { discountPercent: 12.5 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('defaults and edge cases', () => {
  it('quantity 0 and price 0 are allowed', () => {
    expect(inv([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    expect(inv([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
  });
  it('options may be omitted or empty', () => {
    expect(inv([{ unitPrice: 1, quantity: 1 }], {}).totalCents).toBe(100);
    expect(inv([{ unitPrice: 1, quantity: 1 }]).totalCents).toBe(100);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.stringify(items);
    inv(items, { discountPercent: 5 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['items not array', () => inv(null)],
    ['items undefined', () => inv(undefined)],
    ['item null', () => inv([null])],
    ['negative price', () => inv([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => inv([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => inv([{ ...ok, unitPrice: Infinity }])],
    ['string price', () => inv([{ ...ok, unitPrice: '1' }])],
    ['missing price', () => inv([{ quantity: 1 }])],
    ['3 decimal price 1.005', () => inv([{ ...ok, unitPrice: 1.005 }])],
    ['3 decimal price 0.001', () => inv([{ ...ok, unitPrice: 0.001 }])],
    ['3 decimal price on large value', () => inv([{ ...ok, unitPrice: 10000000.001 }])],
    ['3 decimal price on huge value', () => inv([{ ...ok, unitPrice: 123456789.123 }])],
    ['negative quantity', () => inv([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => inv([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => inv([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => inv([{ unitPrice: 1 }])],
    ['negative tax', () => inv([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => inv([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => inv([{ ...ok, taxRatePercent: Infinity }])],
    ['negative discount', () => inv([ok], { discountPercent: -1 })],
    ['discount > 100', () => inv([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => inv([ok], { discountPercent: NaN })],
    ['null options', () => inv([ok], null)],
    ['overflowing total', () => inv([{ unitPrice: 1e15, quantity: 1e15 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
});

describe('large but valid values', () => {
  it('large price stays exact', () => {
    expect(inv([{ unitPrice: 1234567.89, quantity: 3 }]).subtotalCents).toBe(370370367);
  });
  it('large quantity stays exact', () => {
    expect(inv([{ unitPrice: 0.01, quantity: 1e9 }]).subtotalCents).toBe(1e9);
  });
  it('0 and 100 discount accepted', () => {
    expect(() => inv([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => inv([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});
