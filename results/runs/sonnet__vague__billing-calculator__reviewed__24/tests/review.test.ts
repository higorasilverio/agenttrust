import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('defaults tax and discount to 0', () => {
    const r = calc([{ unitPrice: 10, quantity: 1 }]);
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 0, totalCents: 1000 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 1000, taxCents: 100, totalCents: 1100 });
  });
});

describe('rounding', () => {
  it('tax rounds half up per line, then sums', () => {
    const r = calc([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('tax rounds down below half', () => {
    expect(calc([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(0);
  });
  it('fractional tax rate 8.25%', () => {
    expect(calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('discount is applied per line before tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });
  it('discount rounding per line, summed', () => {
    const r = calc(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  it('each line has own tax rate', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(250);
  });
  it('7.5% tax on 3.30 = 24.75 -> 25', () => {
    expect(calc([{ unitPrice: 1.1, quantity: 3, taxRatePercent: 7.5 }]).taxCents).toBe(25);
  });
  it('discount 100% gives zero tax and total', () => {
    const r = calc([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });
  it('quantity zero is allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('large but valid amounts stay exact', () => {
    expect(calc([{ unitPrice: 1000000, quantity: 1000000 }]).subtotalCents).toBe(1e14);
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
    ['missing quantity', () => calc([{ unitPrice: 1 } as any])],
    ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
    ['negative discount', () => calc([ok], { discountPercent: -1 })],
    ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calc([ok], { discountPercent: NaN })],
    ['null item', () => calc([null as any])],
    ['overflowing total', () => calc([{ unitPrice: 1e15, quantity: 1e6 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
});

describe('misc', () => {
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.stringify(items);
    calc(items);
    expect(JSON.stringify(items)).toBe(copy);
  });
  it('is order independent', () => {
    const a = { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 };
    const b = { unitPrice: 3.33, quantity: 7, taxRatePercent: 8.25 };
    expect(calc([a, b], { discountPercent: 12.5 })).toEqual(calc([b, a], { discountPercent: 12.5 }));
  });
  it('accepts large valid price with 2 decimals', () => {
    expect(calc([{ unitPrice: 90071992547409.91, quantity: 1 }]).subtotalCents).toBe(9007199254740991);
  });
});
