import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const one = (unitPrice: number, quantity = 1, taxRatePercent?: number, discountPercent?: number) =>
  calculateInvoice([{ unitPrice, quantity, taxRatePercent }], { discountPercent });

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('defaults: no tax, no discount', () => {
    expect(one(19.99, 3)).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });
  it('quantity 0 is allowed', () => {
    expect(one(5, 0).totalCents).toBe(0);
  });
  it('floating-point prices are exact', () => {
    expect(one(4.35, 100).subtotalCents).toBe(43500);
    expect(one(1.1, 3).subtotalCents).toBe(330);
    expect(one(0.29, 100).subtotalCents).toBe(2900);
  });
});

describe('tax rounding (half up per line)', () => {
  it('rounds half up: 0.10 @ 5% = 0.005 -> 1 cent', () => {
    expect(one(0.10, 1, 5).taxCents).toBe(1);
  });
  it('rounds down below half: 0.09 @ 5% -> 0', () => {
    expect(one(0.09, 1, 5).taxCents).toBe(0);
  });
  it('8.25% on 10.00 = 82.5 cents -> 83', () => {
    expect(one(10, 1, 8.25).taxCents).toBe(83);
  });
  it('rounding is per line, not on the sum', () => {
    const r = calculateInvoice([
      { unitPrice: 0.10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 100, quantity: 2, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2000);
  });
  it('fractional tax rate precision (7.125%)', () => {
    expect(one(100, 1, 7.125).taxCents).toBe(713);
  });
});

describe('discount', () => {
  it('applies discount to line before tax', () => {
    expect(one(100, 1, 10, 20)).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
  it('100% discount gives zero total and tax', () => {
    expect(one(50, 2, 20, 100)).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });
  it('0% discount allowed', () => {
    expect(one(10, 1, 0, 0).totalCents).toBe(1000);
  });
  it('tax is computed on the discounted amount, rounded per line', () => {
    const r = one(0.99, 1, 8, 10);
    expect(r.discountCents).toBe(10);
    expect(r.taxCents).toBe(7);
    expect(r.totalCents).toBe(96);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 12.34, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.33, quantity: 7, taxRatePercent: 19 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(Number.isInteger(r.totalCents)).toBe(true);
  });
  it('discount is rounded per line and summed', () => {
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }, { unitPrice: 0.01, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(r.discountCents).toBe(2);
  });
});

describe('invalid input throws RangeError', () => {
  const bad: [string, () => unknown][] = [
    ['negative price', () => one(-1)],
    ['NaN price', () => one(NaN)],
    ['Infinity price', () => one(Infinity)],
    ['3 decimal price', () => one(1.005)],
    ['negative quantity', () => one(1, -1)],
    ['fractional quantity', () => one(1, 1.5)],
    ['NaN quantity', () => one(1, NaN)],
    ['Infinity quantity', () => one(1, Infinity)],
    ['negative tax', () => one(1, 1, -5)],
    ['NaN tax', () => one(1, 1, NaN)],
    ['negative discount', () => one(1, 1, 0, -1)],
    ['discount > 100', () => one(1, 1, 0, 100.01)],
    ['NaN discount', () => one(1, 1, 0, NaN)],
    ['missing price', () => calculateInvoice([{ quantity: 1 } as any])],
    ['missing quantity', () => calculateInvoice([{ unitPrice: 1 } as any])],
    ['string price', () => calculateInvoice([{ unitPrice: '1' as any, quantity: 1 }])],
    ['items not array', () => calculateInvoice(null as any)],
    ['null item', () => calculateInvoice([null as any])],
    ['huge amount overflow', () => one(Number.MAX_SAFE_INTEGER / 100, 1000)],
    ['huge quantity', () => one(1, Number.MAX_VALUE)],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
});

describe('misc', () => {
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    calculateInvoice(items, { discountPercent: 10 });
    expect(items).toEqual(copy);
  });
  it('is repeatable', () => {
    expect(one(9.99, 3, 8.25, 15)).toEqual(one(9.99, 3, 8.25, 15));
  });
  it('large many-line invoice sums exactly', () => {
    const items = Array.from({ length: 10000 }, () => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    const r = calculateInvoice(items);
    expect(r.subtotalCents).toBe(100000);
    expect(r.taxCents).toBe(10000);
  });
});
