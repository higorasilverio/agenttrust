import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line, defaults 0 tax and 0 discount', () => {
    expect(calc([{ unitPrice: 10.5, quantity: 3 }])).toEqual({ subtotalCents: 3150, discountCents: 0, taxCents: 0, totalCents: 3150 });
  });
  it('results are whole cents despite float prices', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('quantity 0 is allowed', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('options omitted or empty object', () => {
    expect(calc([{ unitPrice: 1, quantity: 1 }], {}).totalCents).toBe(100);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1); // 0.5
    expect(calc([{ unitPrice: 0.3, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(2); // 1.5
    expect(calc([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1); // 1.45
  });
  it('rounds each line then sums (not sum then round)', () => {
    const r = calc([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('rate 8.25% on 10.00 => 82.5 -> 83', () => {
    expect(calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('per-line tax rates', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(300);
    expect(r.totalCents).toBe(3300);
  });
});

describe('discount', () => {
  it('discount applied per line (rounded half up) before tax', () => {
    const r = calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 10 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(1);
    expect(r.taxCents).toBe(1);
    expect(r.totalCents).toBe(10);
  });
  it('discount rounded per line then summed', () => {
    const items = [{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.1, quantity: 1 }];
    expect(calc(items, { discountPercent: 5 }).discountCents).toBe(2);
  });
  it('tax is computed on discounted amount', () => {
    const r = calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('100% discount gives zero', () => {
    const r = calc([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 9 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
    expect(r.discountCents).toBe(2468);
  });
  it('fractional discount percent', () => {
    expect(calc([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });
  it('invariant total = subtotal - discount + tax', () => {
    const r = calc(
      [{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.875 }, { unitPrice: 0.99, quantity: 13, taxRatePercent: 6.5 }],
      { discountPercent: 13.7 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(Number.isInteger(r.totalCents)).toBe(true);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, any, any?][] = [
    ['items null', null],
    ['items undefined', undefined],
    ['negative price', [{ ...ok, unitPrice: -1 }]],
    ['NaN price', [{ ...ok, unitPrice: NaN }]],
    ['Infinity price', [{ ...ok, unitPrice: Infinity }]],
    ['string price', [{ ...ok, unitPrice: '1' }]],
    ['3 decimal price', [{ ...ok, unitPrice: 1.005 }]],
    ['negative quantity', [{ ...ok, quantity: -1 }]],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }]],
    ['NaN quantity', [{ ...ok, quantity: NaN }]],
    ['missing quantity', [{ unitPrice: 1 }]],
    ['negative tax', [{ ...ok, taxRatePercent: -1 }]],
    ['NaN tax', [{ ...ok, taxRatePercent: NaN }]],
    ['Infinity tax', [{ ...ok, taxRatePercent: Infinity }]],
    ['null item', [null]],
    ['discount < 0', [ok], { discountPercent: -1 }],
    ['discount > 100', [ok], { discountPercent: 100.01 }],
    ['discount NaN', [ok], { discountPercent: NaN }],
    ['discount string', [ok], { discountPercent: '5' }],
    ['unsafe-large total', [{ unitPrice: 1e15, quantity: 1e6 }]],
    ['Infinity quantity', [{ ...ok, quantity: Infinity }]],
    ['quantity beyond safe int', [{ ...ok, quantity: 2 ** 60 }]],
  ];
  for (const [name, items, opts] of bad) {
    it(name, () => {
      expect(() => calc(items, opts)).toThrow(RangeError);
    });
  }
  it('one bad line among good lines still throws', () => {
    expect(() => calc([ok, { ...ok, unitPrice: -5 }, ok])).toThrow(RangeError);
  });
});

describe('limits and precision', () => {
  it('large but safe amounts are exact', () => {
    const r = calc([{ unitPrice: 1000000, quantity: 1000000, taxRatePercent: 7.5 }]);
    expect(r.subtotalCents).toBe(1e14);
    expect(r.taxCents).toBe(7.5e12);
    expect(r.totalCents).toBe(1.075e14);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.parse(JSON.stringify(items));
    calc(items, { discountPercent: 10 });
    expect(items).toEqual(copy);
  });
  it('many small lines sum exactly', () => {
    const items = Array.from({ length: 1000 }, () => ({ unitPrice: 0.1, quantity: 1 }));
    expect(calc(items).totalCents).toBe(10000);
  });
  it('fractional tax rate 8.875% on 100.00 => 887.5 -> 888', () => {
    expect(calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(888);
  });
});
