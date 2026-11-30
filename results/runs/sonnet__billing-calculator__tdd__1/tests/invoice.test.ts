import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for 19.99 x 3 and sums lines', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
});

describe('tax', () => {
  it('applies tax to the discounted line amount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(74); // 900 * 8.25% = 74.25
    expect(r.totalCents).toBe(1000 - 100 + 74);
  });
  it('rounds half up per line and uses per-line rates', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5 -> 1
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }, // 0.5 -> 1
      { unitPrice: 1, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(2);
  });
});

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  it.each([-1, NaN, Infinity, -Infinity])('rejects unitPrice %s', (unitPrice) => {
    expect(() => calculateInvoice([{ ...ok, unitPrice }])).toThrow(RangeError);
  });
  it.each([0, -1, 1.5, NaN, Infinity])('rejects quantity %s', (quantity) => {
    expect(() => calculateInvoice([{ ...ok, quantity }])).toThrow(RangeError);
  });
  it.each([-0.01, NaN, Infinity, -Infinity])('rejects taxRatePercent %s', (taxRatePercent) => {
    expect(() => calculateInvoice([{ ...ok, taxRatePercent }])).toThrow(RangeError);
  });
  it.each([-0.01, 100.01, NaN, Infinity, -Infinity])('rejects discountPercent %s', (discountPercent) => {
    expect(() => calculateInvoice([ok], { discountPercent })).toThrow(RangeError);
  });
  it('rejects invalid discountPercent even with no items', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });
  it('accepts boundaries', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 1, taxRatePercent: 0 }], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('immutability', () => {
  it('does not change the input', () => {
    const items = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 5 };
    const copy = JSON.parse(JSON.stringify({ items, options }));
    calculateInvoice(items, options);
    expect({ items, options }).toEqual(copy);
  });
});

describe('discount', () => {
  it('rounds half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(8); // 7.5 -> 8
    expect(r.totalCents).toBe(7);
  });
  it('does not round the sum again', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2); // 0.5 -> 1 per line
  });
  it('rounds down below half and supports 2-decimal percents', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 22.4 }).discountCents).toBe(22);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(83);
  });
});
