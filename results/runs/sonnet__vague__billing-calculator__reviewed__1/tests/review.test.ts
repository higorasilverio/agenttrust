import { describe, it, expect } from 'vitest';
import { calculateInvoice as c } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(c([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    expect(c([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(c([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(c([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(c([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
  it('total = subtotal - discount + tax', () => {
    const r = c([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 15 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    c(items);
    expect(items).toEqual([{ unitPrice: 1, quantity: 1 }]);
  });
});

describe('tax', () => {
  it('rounds half up (0.5 cent -> 1)', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 0.05 }]).taxCents).toBe(1);
  });
  it('rounds below half down', () => {
    expect(c([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(8);
  });
  it('rounds each line separately, then sums', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(c([line, line, line]).taxCents).toBe(3);
  });
  it('each line uses its own rate', () => {
    const r = c([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1500);
  });
  it('quantity multiplies before tax', () => {
    expect(c([{ unitPrice: 0.99, quantity: 7, taxRatePercent: 8.25 }]).taxCents).toBe(57);
  });
});

describe('discount', () => {
  it('applied before tax', () => {
    const r = c([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount gives zero total and tax', () => {
    const r = c([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 8 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
  it('default discount is 0', () => {
    expect(c([{ unitPrice: 5, quantity: 1 }], {}).discountCents).toBe(0);
  });
  it('discount rounds half up to the cent per line', () => {
    expect(c([{ unitPrice: 0.1, quantity: 1 }], { discountPercent: 5 }).discountCents).toBe(1);
  });
  it('discount is computed per line and summed', () => {
    const l = { unitPrice: 0.1, quantity: 1 };
    const r = c([l, l, l], { discountPercent: 5 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(27);
  });
  it('fractional discount percent works', () => {
    expect(c([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(1250);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const cases: [string, () => unknown][] = [
    ['items not array', () => c(null as any)],
    ['item null', () => c([null as any])],
    ['negative price', () => c([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => c([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => c([{ ...ok, unitPrice: Infinity }])],
    ['string price', () => c([{ ...ok, unitPrice: '1' as any }])],
    ['missing price', () => c([{ quantity: 1 } as any])],
    ['3 decimal price', () => c([{ ...ok, unitPrice: 1.005 }])],
    ['0.001 price', () => c([{ ...ok, unitPrice: 0.001 }])],
    ['negative quantity', () => c([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => c([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => c([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => c([{ unitPrice: 1 } as any])],
    ['negative tax', () => c([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => c([{ ...ok, taxRatePercent: NaN }])],
    ['negative discount', () => c([ok], { discountPercent: -1 })],
    ['discount slightly over 100', () => c([ok], { discountPercent: 100.01 })],
    ['discount 101', () => c([ok], { discountPercent: 101 })],
    ['NaN discount', () => c([ok], { discountPercent: NaN })],
  ];
  for (const [name, fn] of cases) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('invalid line rejected even when other lines are fine', () => {
    expect(() => c([ok, { ...ok, quantity: -2 }])).toThrow(RangeError);
  });
});

describe('limits / precision', () => {
  it('quantity zero is allowed', () => {
    expect(c([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('large amounts remain exact', () => {
    const r = c([{ unitPrice: 99999999.99, quantity: 1000, taxRatePercent: 7.5 }]);
    expect(r.subtotalCents).toBe(9999999999000);
    expect(r.taxCents).toBe(749999999925);
  });
  it('results beyond safe integer range throw', () => {
    expect(() => c([{ unitPrice: 1e13, quantity: 1e6 }])).toThrow(RangeError);
  });
  it('unsafe subtotal is never returned imprecisely (even with 100% discount)', () => {
    try {
      const r = c([{ unitPrice: 90071992547409.91, quantity: 3 }], { discountPercent: 100 });
      expect(Number.isSafeInteger(r.subtotalCents)).toBe(true);
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
    }
  });
  it('huge price with sub-cent garbage is rejected', () => {
    expect(() => c([{ unitPrice: 1e13 + 0.004, quantity: 1 }])).toThrow(RangeError);
  });
});
