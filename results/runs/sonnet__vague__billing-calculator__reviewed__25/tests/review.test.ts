import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns whole cents for simple input', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997,
    });
  });
  it('empty items gives zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float error (1.15, 0.07)', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });
  it('tax rounds half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('tax is rounded per line, then summed', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(2100);
  });
  it('discount applied before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('discounted line amount rounds half up (0.05 at 50% off -> 3 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.totalCents).toBe(3);
    expect(r.discountCents).toBe(2);
  });
  it('discounted line rounds half up per line (two lines of 0.05 at 50% -> 6)', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.totalCents).toBe(6);
  });
  it('totals are consistent', () => {
    const r = calculateInvoice(
      [{ unitPrice: 3.33, quantity: 7, taxRatePercent: 7.5 }, { unitPrice: 0.99, quantity: 13, taxRatePercent: 19 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(Number.isInteger(r.totalCents)).toBe(true);
  });
  it('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
  it('quantity 0 is allowed', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    const copy = JSON.parse(JSON.stringify(items));
    calculateInvoice(items);
    expect(items).toEqual(copy);
  });
  it('is deterministic across calls', () => {
    const items = [{ unitPrice: 1.1, quantity: 3, taxRatePercent: 8.25 }];
    expect(calculateInvoice(items)).toEqual(calculateInvoice(items));
  });
  it('handles tiny exponent-form tax rate', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 1e-7 }]);
    expect(r.taxCents).toBe(0);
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
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['missing quantity', () => calculateInvoice([{ unitPrice: 1 } as any])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['discount < 0', () => calculateInvoice([ok], { discountPercent: -0.01 })],
    ['discount > 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['items not array', () => calculateInvoice(null as any)],
    ['null item', () => calculateInvoice([null as any])],
    ['null options', () => calculateInvoice([ok], null as any)],
    ['overflow beyond safe integer', () => calculateInvoice([{ unitPrice: 1e15, quantity: 1e10 }])],
    ['huge quantity', () => calculateInvoice([{ ...ok, quantity: 1e300 }])],
  ];
  for (const [name, fn] of bad) {
    it(name, () => expect(fn).toThrow(RangeError));
  }
});
