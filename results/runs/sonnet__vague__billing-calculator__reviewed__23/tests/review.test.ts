import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const one = (unitPrice: number, quantity: number, taxRatePercent?: number, discountPercent?: number) =>
  calculateInvoice([{ unitPrice, quantity, taxRatePercent }], { discountPercent });

describe('basic', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('options default to no discount', () => {
    expect(calculateInvoice([{ unitPrice: 10.5, quantity: 2 }])).toEqual({
      subtotalCents: 2100, discountCents: 0, taxCents: 0, totalCents: 2100,
    });
  });
  it('results are exact whole cents for float-unfriendly prices', () => {
    expect(one(0.1, 3).subtotalCents).toBe(30);
    expect(one(19.99, 3).subtotalCents).toBe(5997);
    expect(one(1.15, 100).subtotalCents).toBe(11500);
  });
  it('total = subtotal - discount + tax', () => {
    expect(one(100, 1, 10, 20)).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
});

describe('rounding', () => {
  it('tax rounds half up per line', () => {
    expect(one(0.1, 1, 5).taxCents).toBe(1); // 0.005
    expect(one(0.3, 1, 5).taxCents).toBe(2); // 0.015
  });
  it('tax rounds down below half', () => {
    expect(one(0.09, 1, 5).taxCents).toBe(0); // 0.0045
  });
  it('each line is rounded separately, then summed', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('lines use their own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(100 + 0 + 83);
  });
  it('discount applied to each line before tax', () => {
    const r = one(10, 1, 10, 10);
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });
  it('discounted line rounds half up to the cent (0.05 at 50% -> 0.03)', () => {
    const r = one(0.05, 1, 0, 50);
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(3);
  });
  it('discount is rounded per line, not on the total', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.totalCents).toBe(6);
  });
  it('tax is computed on the rounded discounted line', () => {
    expect(one(0.05, 1, 10, 50).taxCents).toBe(0); // 3c * 10% = 0.3
  });
  it('100% discount gives zero total and tax', () => {
    const r = one(9.99, 3, 20, 100);
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
    expect(r.discountCents).toBe(r.subtotalCents);
  });
  it('fractional discount percent works', () => {
    expect(one(100, 1, 0, 12.5).discountCents).toBe(1250);
  });
  it('quantity multiplies before rounding', () => {
    expect(one(0.33, 3, 7).taxCents).toBe(7); // 0.0693
  });
  it('no float drift', () => {
    expect(one(20.05, 1, 8.25).taxCents).toBe(165);
    expect(one(1.1, 1, 10).taxCents).toBe(11);
  });
  it('accepts tax rates finer than 2 decimals (7.625%)', () => {
    expect(one(100, 1, 7.625).taxCents).toBe(763);
  });
});

describe('zero values', () => {
  it('zero quantity and zero price are allowed', () => {
    expect(one(5, 0).totalCents).toBe(0);
    expect(one(0, 5).totalCents).toBe(0);
  });
});

describe('invalid input throws RangeError', () => {
  const bad: [string, () => unknown][] = [
    ['negative price', () => one(-1, 1)],
    ['NaN price', () => one(NaN, 1)],
    ['Infinity price', () => one(Infinity, 1)],
    ['price with 3 decimals', () => one(1.005, 1)],
    ['string price', () => one('1' as any, 1)],
    ['missing price', () => calculateInvoice([{ quantity: 1 } as any])],
    ['negative quantity', () => one(1, -1)],
    ['fractional quantity', () => one(1, 1.5)],
    ['NaN quantity', () => one(1, NaN)],
    ['Infinity quantity', () => one(1, Infinity)],
    ['missing quantity', () => calculateInvoice([{ unitPrice: 1 } as any])],
    ['negative tax', () => one(1, 1, -5)],
    ['NaN tax', () => one(1, 1, NaN)],
    ['Infinity tax', () => one(1, 1, Infinity)],
    ['negative discount', () => one(1, 1, 0, -1)],
    ['discount > 100', () => one(1, 1, 0, 100.01)],
    ['NaN discount', () => one(1, 1, 0, NaN)],
    ['items not an array', () => calculateInvoice(null as any)],
    ['null item', () => calculateInvoice([null as any])],
    ['null options', () => calculateInvoice([], null as any)],
    ['amount beyond safe integer', () => one(1e15, 1e6)],
    ['huge quantity overflow', () => one(1, Number.MAX_SAFE_INTEGER * 4)],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('invalid item among valid ones still throws', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }, { unitPrice: -1, quantity: 1 }]),
    ).toThrow(RangeError);
  });
});

describe('large values', () => {
  it('stays exact for large but safe amounts', () => {
    expect(one(1000000, 1000).subtotalCents).toBe(100_000_000_000);
    expect(one(99999999.99, 3).subtotalCents).toBe(29999999997);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.parse(JSON.stringify(items));
    calculateInvoice(items, { discountPercent: 10 });
    expect(items).toEqual(copy);
  });
});
