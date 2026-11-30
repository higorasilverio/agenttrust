import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const calc = (items: any, options?: any) => calculateInvoice(items, options);

describe('basic', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('single line, no discount, no tax', () => {
    expect(calc([{ unitPrice: 10.5, quantity: 3 }])).toEqual({
      subtotalCents: 3150, discountCents: 0, taxCents: 0, totalCents: 3150,
    });
  });
  it('float-prone prices are exact (1.15, 0.29, 19.99)', () => {
    expect(calc([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calc([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('options default to none', () => {
    expect(calc([{ unitPrice: 1, quantity: 1 }], undefined).totalCents).toBe(100);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc(
      [{ unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 }, { unitPrice: 3.33, quantity: 3, taxRatePercent: 5 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('tax and rounding', () => {
  it('tax rounds half up per line', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1); // 0.005
    expect(calc([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0); // 0.0045
  });
  it('each line uses its own rate and is rounded separately, then summed', () => {
    const items = Array(3).fill({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 });
    expect(calc(items).taxCents).toBe(3);
    const mixed = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(mixed.taxCents).toBe(100);
  });
  it('fractional rate 8.25%', () => {
    expect(calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(825);
  });
});

describe('discount', () => {
  it('applied to each line before tax', () => {
    const r = calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
  it('discount rounded per line (half up), not on the invoice total', () => {
    const r = calc([{ unitPrice: 0.01, quantity: 1 }, { unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(2);
    expect(r.discountCents).toBe(0);
  });
  it('100% discount gives zero total and zero tax', () => {
    const r = calc([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });
  it('0 and 100 accepted, fractional accepted', () => {
    expect(() => calc([], { discountPercent: 0 })).not.toThrow();
    expect(() => calc([], { discountPercent: 100 })).not.toThrow();
    expect(calc([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });
  it('line is discounted, taxed and rounded once (no double rounding)', () => {
    // 0.01 at 50% off = 0.005; tax 50% -> exact line total 0.0075 -> 1 cent.
    // Double rounding (net->1, tax 0.5->1) gives 2.
    const r = calc([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(1);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, any, any?][] = [
    ['negative price', [{ ...ok, unitPrice: -1 }]],
    ['NaN price', [{ ...ok, unitPrice: NaN }]],
    ['Infinity price', [{ ...ok, unitPrice: Infinity }]],
    ['3 decimal price', [{ ...ok, unitPrice: 1.005 }]],
    ['tiny sub-cent price', [{ ...ok, unitPrice: 1e-9 }]],
    ['string price', [{ ...ok, unitPrice: '1' }]],
    ['missing price', [{ quantity: 1 }]],
    ['negative quantity', [{ ...ok, quantity: -1 }]],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }]],
    ['NaN quantity', [{ ...ok, quantity: NaN }]],
    ['missing quantity', [{ unitPrice: 1 }]],
    ['negative tax', [{ ...ok, taxRatePercent: -1 }]],
    ['NaN tax', [{ ...ok, taxRatePercent: NaN }]],
    ['null item', [null]],
    ['items not array', 'abc'],
    ['items null', null],
    ['discount negative', [ok], { discountPercent: -1 }],
    ['discount > 100', [ok], { discountPercent: 100.01 }],
    ['discount NaN', [ok], { discountPercent: NaN }],
    ['options null', [ok], null],
    ['huge amount', [{ unitPrice: 1e13, quantity: 1e13 }]],
    ['huge price', [{ unitPrice: 1e300, quantity: 1 }]],
  ];
  for (const [name, items, opts] of bad) {
    it(name, () => {
      expect(() => calc(items, opts)).toThrow(RangeError);
    });
  }
  it('invalid item among valid ones still throws', () => {
    expect(() => calc([ok, { ...ok, quantity: -2 }])).toThrow(RangeError);
  });
});

describe('edge cases', () => {
  it('quantity 0 is allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    calc(items, { discountPercent: 10 });
    expect(items).toEqual(copy);
  });
  it('large but valid amounts stay exact', () => {
    expect(calc([{ unitPrice: 1000000.01, quantity: 1000000 }]).subtotalCents).toBe(100000001000000);
  });
  it('results are integers', () => {
    const r = calc([{ unitPrice: 3.33, quantity: 3, taxRatePercent: 7.77 }], { discountPercent: 33.3 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});
