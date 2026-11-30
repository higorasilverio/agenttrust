import { describe, it, expect } from 'vitest';
import { calculateInvoice as c } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(c([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    expect(c([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(c([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
    expect(c([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('total = subtotal - discount + tax', () => {
    const r = c([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 200, taxCents: 80, totalCents: 880 });
  });
  it('defaults: no tax, no discount', () => {
    expect(c([{ unitPrice: 5, quantity: 2 }]).totalCents).toBe(1000);
  });
  it('quantity 0 and price 0 allowed', () => {
    expect(c([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    expect(c([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
  });
});

describe('rounding', () => {
  it('tax rounds half up (0.5 cent -> up)', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 0.05 }]).taxCents).toBe(1);
  });
  it('tax below half rounds down', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 0.049 }]).taxCents).toBe(0);
  });
  it('tax is rounded per line, then summed', () => {
    // each line: 10 cents * 15% = 1.5 -> 2; three lines = 6 (aggregate would be 5)
    const items = Array(3).fill({ unitPrice: 0.1, quantity: 1, taxRatePercent: 15 });
    expect(c(items).taxCents).toBe(6);
  });
  it('8.25% of 10.00 = 82.5 -> 83', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('29 cents * 50% = 14.5 -> 15', () => {
    expect(c([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(15);
  });
  it('each line has its own tax rate', () => {
    const r = c([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(300);
  });
  it('discount applied before tax', () => {
    const r = c([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(90);
    expect(r.discountCents).toBe(100);
  });
  it('discount rounded per line and summed', () => {
    // 33 cents * 33% = 10.89 -> 11 per line
    const items = Array(2).fill({ unitPrice: 0.33, quantity: 1 });
    const r = c(items, { discountPercent: 33 });
    expect(r.discountCents).toBe(22);
    expect(r.totalCents).toBe(66 - 22);
  });
  it('100% discount zeroes tax and total', () => {
    const r = c([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2997, discountCents: 2997, taxCents: 0, totalCents: 0 });
  });
  it('results are integers', () => {
    const r = c([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 7.77 }], { discountPercent: 12.5 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => c([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => c([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => c([{ ...ok, unitPrice: Infinity }])],
    ['3 decimal price', () => c([{ ...ok, unitPrice: 1.005 }])],
    ['string price', () => c([{ ...ok, unitPrice: '1' as any }])],
    ['missing price', () => c([{ quantity: 1 } as any])],
    ['negative quantity', () => c([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => c([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => c([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => c([{ unitPrice: 1 } as any])],
    ['negative tax', () => c([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => c([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => c([{ ...ok, taxRatePercent: Infinity }])],
    ['discount > 100', () => c([ok], { discountPercent: 100.01 })],
    ['negative discount', () => c([ok], { discountPercent: -1 })],
    ['NaN discount', () => c([ok], { discountPercent: NaN })],
    ['items not array', () => c(null as any)],
    ['null item', () => c([null as any])],
    ['null discount', () => c([ok], { discountPercent: null as any })],
    ['null tax', () => c([{ ...ok, taxRatePercent: null as any }])],
    ['unsafe-large amount', () => c([{ unitPrice: 1e15, quantity: 1e15 }])],
    ['huge quantity', () => c([{ unitPrice: 1, quantity: 1e300 }])],
    ['tax overflow beyond safe integer', () => c([{ unitPrice: 9e12, quantity: 1, taxRatePercent: 1e9 }])],
  ];
  for (const [name, fn] of bad) it(name, () => expect(fn).toThrow(RangeError));
  it('boundary discounts 0 and 100 are valid', () => {
    expect(() => c([ok], { discountPercent: 0 })).not.toThrow();
    expect(() => c([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('misc', () => {
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    c(items, { discountPercent: 5 });
    expect(items).toEqual(copy);
  });
  it('large but safe amounts are exact', () => {
    expect(c([{ unitPrice: 12345678.9, quantity: 1000 }]).subtotalCents).toBe(1234567890000);
  });
});
