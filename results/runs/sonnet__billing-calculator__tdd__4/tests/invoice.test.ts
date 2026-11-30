import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact in cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
});

describe('discount', () => {
  it('rounds half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(23);
    expect(r.totalCents).toBe(202);
  });
  it('rounds down below half', () => {
    expect(calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(22);
  });
  it('sums per-line rounded values', () => {
    const items = [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 10 }).discountCents).toBe(2);
  });
  it('supports fractional percent exactly', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(83);
  });
});

describe('tax', () => {
  it('applies to discounted amount, rounded half up', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 8.25 });
    expect(r.taxCents).toBe(76);
    expect(r.totalCents).toBe(1000 - 83 + 76);
  });
  it('rounds per line', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('avoids float errors on exact halves', () => {
    expect(calculateInvoice([{ unitPrice: 0.02, quantity: 1, taxRatePercent: 25 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(1);
  });
});

describe('validation and immutability', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([
    [{ ...ok, unitPrice: -1 }, {}],
    [{ ...ok, unitPrice: NaN }, {}],
    [{ ...ok, unitPrice: Infinity }, {}],
    [{ ...ok, quantity: 0 }, {}],
    [{ ...ok, quantity: -1 }, {}],
    [{ ...ok, quantity: 1.5 }, {}],
    [{ ...ok, quantity: NaN }, {}],
    [{ ...ok, taxRatePercent: -1 }, {}],
    [{ ...ok, taxRatePercent: Infinity }, {}],
    [ok, { discountPercent: -1 }],
    [ok, { discountPercent: 100.01 }],
    [ok, { discountPercent: NaN }],
  ])('throws RangeError %j %j', (item, opts) => {
    expect(() => calculateInvoice([item], opts)).toThrow(RangeError);
  });
  it('accepts discount 0 and 100', () => {
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 0 }).totalCents).toBe(100);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }];
    const opts = { discountPercent: 10 };
    const copy = JSON.stringify([items, opts]);
    calculateInvoice(items, opts);
    expect(JSON.stringify([items, opts])).toBe(copy);
  });
});
