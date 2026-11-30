import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);

describe('basics', () => {
  it('empty items gives zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents (19.99 * 3)', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('0.1+0.2 style prices are exact', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]).totalCents).toBe(30);
  });
  it('defaults: no tax, no discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000 });
  });
  it('quantity 0 is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('options may be omitted / empty', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], {}).totalCents).toBe(100);
  });
});

describe('rounding', () => {
  it('tax rounds half up per line (0.5 cent -> up)', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
  });
  it('tax below half rounds down', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.49 }]).taxCents).toBe(0);
  });
  it('tax is rounded per line, then summed', () => {
    const line = { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 };
    expect(calculateInvoice([line, line]).taxCents).toBe(2);
  });
  it('8.25% tax on 9.99', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(82);
  });
  it('discount applied per line before tax, rounded half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.subtotalCents).toBe(5);
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(5);
  });
  it('discount rounding is per line (three lines)', () => {
    const l = { unitPrice: 0.05, quantity: 1 };
    expect(calculateInvoice([l, l, l], { discountPercent: 10 }).totalCents).toBe(15);
  });
  it('tax is computed on discounted amount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('tax uses rounded discounted line, not unrounded', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(3);
  });
  it('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('fractional tax rate with 4 decimals is not truncated', () => {
    expect(calculateInvoice([{ unitPrice: 1000000, quantity: 1, taxRatePercent: 0.0001 }]).taxCents).toBe(100);
  });
  it('discount 100% gives zero total and tax', () => {
    const r = calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2468, discountCents: 2468, taxCents: 0, totalCents: 0 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 33.33, quantity: 7, taxRatePercent: 7.7 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('floating point trap: 1.15 price exact', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('results are integers', () => {
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 3, taxRatePercent: 8.875 }], { discountPercent: 33.3333 });
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('invalid input throws RangeError', () => {
  it('non-array items', () => {
    expect(bad(null)).toThrow(RangeError);
    expect(bad(undefined)).toThrow(RangeError);
    expect(bad({})).toThrow(RangeError);
  });
  it('null item', () => expect(bad([null])).toThrow(RangeError));
  it('negative price', () => expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError));
  it('NaN / Infinity price', () => {
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });
  it('string price', () => expect(bad([{ unitPrice: '1.00', quantity: 1 }])).toThrow(RangeError));
  it('missing price', () => expect(bad([{ quantity: 1 }])).toThrow(RangeError));
  it('more than 2 decimals in price', () => {
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });
  it('negative / fractional / NaN / string / missing quantity', () => {
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: Infinity }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: '2' }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1 }])).toThrow(RangeError);
  });
  it('negative / NaN / Infinity tax rate', () => {
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
  });
  it('discount out of range', () => {
    const i = [{ unitPrice: 1, quantity: 1 }];
    expect(bad(i, { discountPercent: -0.01 })).toThrow(RangeError);
    expect(bad(i, { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad(i, { discountPercent: NaN })).toThrow(RangeError);
    expect(bad(i, { discountPercent: '10' })).toThrow(RangeError);
  });
  it('null options', () => expect(bad([], null)).toThrow(RangeError));
  it('discount boundaries 0 and 100 are valid', () => {
    const i = [{ unitPrice: 1, quantity: 1 }];
    expect(bad(i, { discountPercent: 0 })).not.toThrow();
    expect(bad(i, { discountPercent: 100 })).not.toThrow();
  });
  it('a bad item later in the list still throws', () => {
    expect(bad([{ unitPrice: 1, quantity: 1 }, { unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('limits', () => {
  it('amounts beyond safe integer cents throw instead of returning imprecise numbers', () => {
    expect(bad([{ unitPrice: 1e13, quantity: 1e6 }])).toThrow(RangeError);
  });
  it('huge tax rate that overflows tax throws', () => {
    expect(bad([{ unitPrice: 1e10, quantity: 1e5, taxRatePercent: 1e9 }])).toThrow(RangeError);
  });
  it('large but safe totals are exact', () => {
    expect(calculateInvoice([{ unitPrice: 1000000, quantity: 1000000 }]).totalCents).toBe(1e14);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1, taxRatePercent: 5 }];
    const copy = JSON.stringify(items);
    calculateInvoice(items, { discountPercent: 5 });
    expect(JSON.stringify(items)).toBe(copy);
  });
});
