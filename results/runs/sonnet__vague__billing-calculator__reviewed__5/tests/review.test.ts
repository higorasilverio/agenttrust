import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to cents exactly', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 1.1, quantity: 1 }]).subtotalCents).toBe(110);
    expect(calc([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
  });
  it('defaults: no tax, no discount, options optional', () => {
    const r = calc([{ unitPrice: 10, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 500, taxCents: 50, totalCents: 550 });
  });
});

describe('rounding', () => {
  it('tax rounds half up per line (0.5 cent -> 1)', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('tax rounds down below half', () => {
    expect(calc([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0);
  });
  it('rounds each line separately, then sums', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calc([line, line, line]).taxCents).toBe(3);
  });
  it('discount is applied per line with half-up rounding', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(4);
  });
  it('discountCents is the sum of per-line rounded discounts', () => {
    const line = { unitPrice: 0.05, quantity: 1 };
    expect(calc([line, line], { discountPercent: 10 }).discountCents).toBe(2);
  });
  it('tax is computed on the discounted line', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(90);
  });
  it('each line uses its own tax rate', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(100 + 0 + 83);
  });
  it('fractional percent discount', () => {
    const r = calc([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(1250);
  });
  it('is exact on float-hostile values', () => {
    expect(calc([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calc([{ unitPrice: 4.35, quantity: 1 }]).subtotalCents).toBe(435);
    expect(calc([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(8);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.stringify(items);
    calc(items, { discountPercent: 10 });
    expect(JSON.stringify(items)).toBe(copy);
  });
  it('is deterministic across calls', () => {
    const mk = () => calc([{ unitPrice: 1.23, quantity: 7, taxRatePercent: 8.25 }], { discountPercent: 3 });
    expect(mk()).toEqual(mk());
  });
});

describe('boundaries', () => {
  it('100% discount gives zero tax and total', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('0 quantity and 0 price are allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    expect(calc([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => calc([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calc([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calc([{ ...ok, unitPrice: Infinity }])],
    ['3-decimal price 1.005', () => calc([{ ...ok, unitPrice: 1.005 }])],
    ['3-decimal price 0.001', () => calc([{ ...ok, unitPrice: 0.001 }])],
    ['string price', () => calc([{ ...ok, unitPrice: '1' as any }])],
    ['negative quantity', () => calc([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calc([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calc([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => calc([{ unitPrice: 1 } as any])],
    ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => calc([{ ...ok, taxRatePercent: Infinity }])],
    ['negative discount', () => calc([ok], { discountPercent: -1 })],
    ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calc([ok], { discountPercent: NaN })],
    ['null item', () => calc([null as any])],
    ['items not array', () => calc(null as any)],
    ['amount beyond safe integer', () => calc([{ unitPrice: 1e15, quantity: 1e6 }])],
    ['huge price', () => calc([{ unitPrice: 1e300, quantity: 1 }])],
    ['unsafe quantity', () => calc([{ ...ok, quantity: 2 ** 60 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('invalid item among valid ones still throws', () => {
    expect(() => calc([ok, { ...ok, quantity: -1 }])).toThrow(RangeError);
  });
});

describe('large values', () => {
  it('exact for large but safe totals', () => {
    expect(calc([{ unitPrice: 1000000.01, quantity: 1000 }]).subtotalCents).toBe(100000001000);
  });
  it('tax rate over 100% is accepted', () => {
    expect(calc([{ unitPrice: 1, quantity: 1, taxRatePercent: 200 }]).taxCents).toBe(200);
  });
});
