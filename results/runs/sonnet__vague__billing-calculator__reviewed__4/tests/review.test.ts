import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty items gives zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
    expect(calc([{ unitPrice: 1.1, quantity: 1 }]).subtotalCents).toBe(110);
  });
  it('defaults: no tax, no discount', () => {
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
    expect(calc([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
  });
  it('tax below half rounds down', () => {
    expect(calc([{ unitPrice: 0.99, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(0);
  });
  it('tax rounded per line, then summed', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }; // 0.5 cent each -> 1
    expect(calc([line, line, line]).taxCents).toBe(3);
  });
  it('8.25% tax on 19.99 = 164.9175 -> 165', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(165);
  });
  it('discount applied per line before tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });
  it('discounted line rounds half up (0.05 at 50% off -> 3 cents)', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.subtotalCents - r.discountCents).toBe(3);
    expect(r.totalCents).toBe(3);
  });
  it('discount rounding is per line', () => {
    const line = { unitPrice: 0.05, quantity: 1 };
    expect(calc([line, line], { discountPercent: 50 }).totalCents).toBe(6);
  });
  it('quantity multiplies before rounding', () => {
    expect(calc([{ unitPrice: 0.33, quantity: 3, taxRatePercent: 7 }]).taxCents).toBe(7);
  });
  it('100% discount gives zero total and zero tax', () => {
    const r = calc([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('fractional discount percent is exact', () => {
    const r = calc([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(1250);
  });
  it('different tax rates per line', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(250);
  });
  it('results are integers and consistent', () => {
    const r = calc([{ unitPrice: 12.34, quantity: 7, taxRatePercent: 8.875 }], { discountPercent: 33.3 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('very small but valid tax rate does not throw', () => {
    expect(() => calc([{ unitPrice: 1, quantity: 1, taxRatePercent: 1e-7 }])).not.toThrow();
  });
  it('very small but valid discount does not throw', () => {
    expect(() => calc([{ unitPrice: 1, quantity: 1 }], { discountPercent: 1e-7 })).not.toThrow();
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => calc([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calc([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calc([{ ...ok, unitPrice: Infinity }])],
    ['3 decimal price', () => calc([{ ...ok, unitPrice: 1.005 }])],
    ['string price', () => calc([{ ...ok, unitPrice: '1' as any }])],
    ['missing price', () => calc([{ quantity: 1 } as any])],
    ['negative quantity', () => calc([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calc([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calc([{ ...ok, quantity: NaN }])],
    ['Infinity quantity', () => calc([{ ...ok, quantity: Infinity }])],
    ['missing quantity', () => calc([{ unitPrice: 1 } as any])],
    ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => calc([{ ...ok, taxRatePercent: Infinity }])],
    ['discount < 0', () => calc([ok], { discountPercent: -0.01 })],
    ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calc([ok], { discountPercent: NaN })],
    ['Infinity discount', () => calc([ok], { discountPercent: Infinity })],
    ['items not array', () => calc(null as any)],
    ['item null', () => calc([null as any])],
    ['amount beyond safe integer', () => calc([{ unitPrice: 1e15, quantity: 1e6 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
  it('discount boundaries 0 and 100 are allowed', () => {
    expect(() => calc([ok], { discountPercent: 0 })).not.toThrow();
    expect(() => calc([ok], { discountPercent: 100 })).not.toThrow();
  });
  it('zero quantity and zero price are valid', () => {
    expect(calc([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('purity', () => {
  it('does not mutate input and is repeatable', () => {
    const items = [{ unitPrice: 1.23, quantity: 2, taxRatePercent: 5 }];
    const snap = JSON.stringify(items);
    const a = calc(items, { discountPercent: 10 });
    const b = calc(items, { discountPercent: 10 });
    expect(a).toEqual(b);
    expect(JSON.stringify(items)).toBe(snap);
  });
});
