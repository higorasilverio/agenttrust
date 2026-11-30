import { describe, it, expect } from 'vitest';
import { calculateInvoice as c } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(c([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('simple line in whole cents', () => {
    expect(c([{ unitPrice: 19.99, quantity: 3 }])).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });
  it('float-trap prices are exact', () => {
    expect(c([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(c([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(c([{ unitPrice: 4.35, quantity: 1 }]).subtotalCents).toBe(435);
  });
  it('quantity 0 is allowed', () => {
    expect(c([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('options undefined works', () => {
    expect(c([{ unitPrice: 1, quantity: 1 }], undefined).totalCents).toBe(100);
  });
});

describe('tax', () => {
  it('rate in percent, half up', () => {
    expect(c([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83); // 82.5 -> 83
  });
  it('rounds half up per line, then sums', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }; // 0.5 cent -> 1
    expect(c([line, line, line]).taxCents).toBe(3);
  });
  it('rounds below half down', () => {
    expect(c([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
  });
  it('different rates per line', () => {
    const r = c([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
    expect(r.totalCents).toBe(31000);
  });
});

describe('discount', () => {
  it('applied per line before tax', () => {
    const r = c([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('100% discount gives zero total', () => {
    const r = c([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.discountCents).toBe(1998);
  });
  it('total = subtotal - discount + tax', () => {
    const r = c(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 7.5 },
        { unitPrice: 0.99, quantity: 3, taxRatePercent: 8.25 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('discounted line amount rounds half up to the cent', () => {
    // 0.05 with 50% off = 2.5 cents -> 3 cents (half up)
    const r = c([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(3);
  });
  it('rounded per line, not on the whole invoice', () => {
    const r = c([{ unitPrice: 0.01, quantity: 1 }, { unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(2);
  });
  it('fractional discount percent', () => {
    expect(c([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(1250);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['items null', () => c(null as any)],
    ['items object', () => c({} as any)],
    ['item null', () => c([null as any])],
    ['negative price', () => c([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => c([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => c([{ ...ok, unitPrice: Infinity }])],
    ['string price', () => c([{ ...ok, unitPrice: '1' as any }])],
    ['undefined price', () => c([{ quantity: 1 } as any])],
    ['3 decimal price 1.005', () => c([{ ...ok, unitPrice: 1.005 }])],
    ['3 decimal price 0.001', () => c([{ ...ok, unitPrice: 0.001 }])],
    ['negative quantity', () => c([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => c([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => c([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => c([{ unitPrice: 1 } as any])],
    ['negative tax', () => c([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => c([{ ...ok, taxRatePercent: NaN }])],
    ['discount < 0', () => c([ok], { discountPercent: -0.01 })],
    ['discount > 100', () => c([ok], { discountPercent: 100.01 })],
    ['discount NaN', () => c([ok], { discountPercent: NaN })],
    ['discount string', () => c([ok], { discountPercent: '5' as any })],
    ['options null', () => c([ok], null as any)],
    ['invalid item with quantity 0', () => c([{ unitPrice: -1, quantity: 0 }])],
    ['overflow', () => c([{ unitPrice: 9e15, quantity: 9e15 }])],
    ['invalid second item', () => c([ok, { ...ok, quantity: -1 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => {
      expect(fn).toThrow(RangeError);
    });
  }
});

describe('limits / precision', () => {
  it('large safe amounts stay exact', () => {
    expect(c([{ unitPrice: 1000000.01, quantity: 1000000 }]).subtotalCents).toBe(100000001000000);
  });
  it('large 2-decimal price is exact', () => {
    expect(c([{ unitPrice: 12345678901.23, quantity: 1 }]).subtotalCents).toBe(1234567890123);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.1, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.parse(JSON.stringify(items));
    c(items, { discountPercent: 5 });
    expect(items).toEqual(copy);
  });
});
