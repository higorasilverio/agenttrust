import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line with tax', () => {
    expect(calc([{ unitPrice: 10, quantity: 3, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 3000, discountCents: 0, taxCents: 300, totalCents: 3300 });
  });
  it('defaults: no tax, no discount', () => {
    expect(calc([{ unitPrice: 1.99, quantity: 1 }]).totalCents).toBe(199);
  });
  it('float-prone prices are exact', () => {
    expect(calc([{ unitPrice: 0.29, quantity: 1 }]).subtotalCents).toBe(29);
    expect(calc([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 19.99, quantity: 100 }]).subtotalCents).toBe(199900);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line (0.5 -> 1)', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('tax rounds below half down', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('tax is rounded per line, then summed', () => {
    const r = calc([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('tax with fractional rate 8.25%', () => {
    expect(calc([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(82);
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(1);
  });
  it('discount applied before tax, rounded half up per line', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r.subtotalCents).toBe(5);
    expect(r.discountCents).toBe(2);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(3);
  });
  it('tax is computed on the discounted amount', () => {
    expect(calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('each line uses its own tax rate', () => {
    const r = calc([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(1500);
  });
  it('100% discount gives zero total', () => {
    const r = calc([{ unitPrice: 10, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 2000, taxCents: 0, totalCents: 0 });
  });
  it('totals are consistent', () => {
    const r = calc([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 7.77 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(Number.isInteger(r.totalCents)).toBe(true);
  });
  it('zero quantity / zero price allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    expect(calc([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['items not array', () => calc(null as any)],
    ['negative price', () => calc([{ unitPrice: -1, quantity: 1 }])],
    ['NaN price', () => calc([{ unitPrice: NaN, quantity: 1 }])],
    ['Infinity price', () => calc([{ unitPrice: Infinity, quantity: 1 }])],
    ['3 decimal price', () => calc([{ unitPrice: 1.005, quantity: 1 }])],
    ['string price', () => calc([{ unitPrice: '1' as any, quantity: 1 }])],
    ['negative quantity', () => calc([{ unitPrice: 1, quantity: -1 }])],
    ['fractional quantity', () => calc([{ unitPrice: 1, quantity: 1.5 }])],
    ['NaN quantity', () => calc([{ unitPrice: 1, quantity: NaN }])],
    ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => calc([{ ...ok, taxRatePercent: Infinity }])],
    ['huge tax rate', () => calc([{ ...ok, taxRatePercent: 1e21 }])],
    ['negative discount', () => calc([ok], { discountPercent: -1 })],
    ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calc([ok], { discountPercent: NaN })],
    ['null item', () => calc([null as any])],
    ['null options', () => calc([ok], null as any)],
    ['unsafe huge total', () => calc([{ unitPrice: 1e15, quantity: 1e15 }])],
    ['huge price', () => calc([{ unitPrice: 1e300, quantity: 1 }])],
    ['unsafe quantity', () => calc([{ unitPrice: 1, quantity: 1e300 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('throws even if a later item is invalid', () => {
    expect(() => calc([ok, { unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('limits', () => {
  it('large but safe amounts are exact', () => {
    expect(calc([{ unitPrice: 1000000, quantity: 1000000 }]).totalCents).toBe(1e14);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1, taxRatePercent: 5 }];
    const copy = JSON.stringify(items);
    calc(items, { discountPercent: 5 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});
