import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents (0.29 * 100, 1.1 * 3)', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).totalCents).toBe(5997);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 500, taxCents: 50, totalCents: 550 });
  });
  it('zero quantity is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line, then lines are added', () => {
    // 0.10 * 8.25% = 0.825c -> 1c ; 3 lines -> 3, not round(2.475)=2
    const items = Array.from({ length: 3 }, () => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
  });
  it('exact half rounds up (tax 0.5c -> 1c)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('just below half rounds down', () => {
    expect(calculateInvoice([{ unitPrice: 0.09, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(0);
  });
  it('tax is computed on the discounted line', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });
  it('discounted line is rounded half up (5c line, 10% off -> 4.5c -> 5c)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.totalCents).toBe(5);
    expect(r.discountCents).toBe(0);
  });
  it('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  it('fractional discount percent is exact', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });
  it('discount 100 gives zero total; discount 0 gives none', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 2 }], { discountPercent: 0 }).discountCents).toBe(0);
  });
  it('result values are integers', () => {
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 8.875 }], { discountPercent: 13.3 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['3 decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
    ['string price', () => calculateInvoice([{ ...ok, unitPrice: '1' as any }])],
    ['undefined price', () => calculateInvoice([{ quantity: 1 } as any])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['undefined quantity', () => calculateInvoice([{ unitPrice: 1 } as any])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['Infinity tax', () => calculateInvoice([{ ...ok, taxRatePercent: Infinity }])],
    ['discount < 0', () => calculateInvoice([ok], { discountPercent: -0.01 })],
    ['discount > 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['items not array', () => calculateInvoice(null as any)],
    ['null item', () => calculateInvoice([null as any])],
    ['null options', () => calculateInvoice([ok], null as any)],
    ['unsafe total', () => calculateInvoice([{ unitPrice: 1e15, quantity: 1e5 }])],
    ['huge quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1e300 }])],
    ['sum of lines overflows', () => calculateInvoice([{ unitPrice: 6e13, quantity: 1 }, { unitPrice: 6e13, quantity: 1 }])],
    ['huge tax rate overflows', () => calculateInvoice([{ unitPrice: 1e10, quantity: 1, taxRatePercent: 1e9 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
});

describe('limits', () => {
  it('large but safe amounts are exact', () => {
    expect(calculateInvoice([{ unitPrice: 12345678.91, quantity: 1000 }]).subtotalCents).toBe(1234567891000);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1.5, quantity: 2, taxRatePercent: 5 }];
    const copy = JSON.stringify(items);
    calculateInvoice(items, { discountPercent: 5 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});
