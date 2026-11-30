import { describe, it, expect } from 'vitest';
import { calculateInvoice as c } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(c([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line, no tax/discount', () => {
    expect(c([{ unitPrice: 19.99, quantity: 3 }])).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });
  it('prices like 1.15 are exact cents', () => {
    expect(c([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(c([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
  });
  it('quantity 0 allowed', () => {
    expect(c([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('tax', () => {
  it('rounds half up per line', () => {
    // 10c * 5% = 0.5c -> 1
    expect(c([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('rounds below half down', () => {
    // 10c * 4.9% = 0.49c -> 0
    expect(c([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('rounds each line then sums (not sum then round)', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(c(items).taxCents).toBe(2);
  });
  it('each line uses its own rate', () => {
    const r = c([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(1000 + 0 + 825);
    expect(r.totalCents).toBe(30000 + 1825);
  });
  it('8.25% on 19.99 = 164.9175c -> 165', () => {
    expect(c([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(165);
  });
});

describe('discount', () => {
  it('applied before tax', () => {
    const r = c([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount gives zero total', () => {
    const r = c([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.discountCents).toBe(r.subtotalCents);
  });
  it('0% discount ok', () => {
    expect(c([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).discountCents).toBe(0);
  });
  it('discount rounds half up per line', () => {
    // 5c with 10% off = 4.5c -> 5
    expect(c([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 }).totalCents).toBe(5);
    expect(
      c([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 }).totalCents,
    ).toBe(10);
  });
  it('invariant: total = subtotal - discount + tax', () => {
    const r = c(
      [{ unitPrice: 12.34, quantity: 7, taxRatePercent: 8.875 }, { unitPrice: 0.99, quantity: 13, taxRatePercent: 5 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('fractional discount', () => {
    expect(c([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });
});

describe('invalid input throws RangeError', () => {
  const bad: [string, any, any?][] = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['string price', [{ unitPrice: '1', quantity: 1 }]],
    ['undefined price', [{ quantity: 1 }]],
    ['3-decimal price', [{ unitPrice: 1.005, quantity: 1 }]],
    ['tiny sub-cent price', [{ unitPrice: 1e-9, quantity: 1 }]],
    ['0.001 price', [{ unitPrice: 0.001, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['undefined quantity', [{ unitPrice: 1 }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['Infinity tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
    ['null item', [null]],
    ['items not array', 'x'],
    ['negative discount', [], { discountPercent: -1 }],
    ['discount > 100', [], { discountPercent: 100.01 }],
    ['NaN discount', [], { discountPercent: NaN }],
    ['Infinity discount', [], { discountPercent: Infinity }],
    ['null options', [], null],
    ['overflow', [{ unitPrice: 1e15, quantity: 1e15 }]],
  ];
  for (const [name, items, opts] of bad) {
    it(name, () => {
      expect(() => c(items, opts)).toThrow(RangeError);
    });
  }
  it('null discountPercent is invalid', () => {
    expect(() => c([], { discountPercent: null as any })).toThrow(RangeError);
  });
  it('invalid item later in list still throws', () => {
    expect(() => c([{ unitPrice: 1, quantity: 1 }, { unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('large values', () => {
  it('large valid price is exact', () => {
    expect(c([{ unitPrice: 12345678901234.56, quantity: 1 }]).subtotalCents).toBe(1234567890123456);
  });
  it('large quantity exact', () => {
    expect(c([{ unitPrice: 0.01, quantity: 1_000_000_000 }]).totalCents).toBe(1_000_000_000);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.stringify(items);
    c(items, { discountPercent: 10 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});
