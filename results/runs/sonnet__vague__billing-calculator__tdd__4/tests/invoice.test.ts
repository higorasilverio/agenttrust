import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums lines exactly in cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount and tax', () => {
  it('rounds discount half up per line, before tax', () => {
    // 1.05 * 10% = 10.5 cents -> 11 per line; two lines => 22
    const r = calculateInvoice(
      [{ unitPrice: 1.05, quantity: 1 }, { unitPrice: 1.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.subtotalCents).toBe(210);
    expect(r.discountCents).toBe(22);
    expect(r.totalCents).toBe(188);
  });
  it('taxes each line with its own rate, rounding half up per line', () => {
    // 100 * 8.25% = 8.25 -> 8 ; 10 * 5% = 0.5 -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });
  it('applies discount before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 500, taxCents: 50, totalCents: 550 });
  });
  it('is exact where floats are not', () => {
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
    // 1.15 * 100 = 114.99999999999999 in floats
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    // 8.25% of 1999 = 164.9175 -> 165 ; 0.07 * 100 floats badly too
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(165);
  });
});

describe('validation', () => {
  const bad: unknown[] = [
    { unitPrice: -1, quantity: 1 },
    { unitPrice: NaN, quantity: 1 },
    { unitPrice: Infinity, quantity: 1 },
    { unitPrice: 1.005, quantity: 1 },
    { unitPrice: 1, quantity: -1 },
    { unitPrice: 1, quantity: 1.5 },
    { unitPrice: 1, quantity: NaN },
    { unitPrice: 1, quantity: 1, taxRatePercent: -1 },
    { unitPrice: 1, quantity: 1, taxRatePercent: NaN },
    null,
  ];
  it.each(bad)('rejects bad item %j', (item) => {
    expect(() => calculateInvoice([item] as any)).toThrow(RangeError);
  });
  it.each([-1, 101, NaN, Infinity])('rejects discount %s', (d) => {
    expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
  });
  it('rejects non-array items', () => {
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
  it('accepts 0 and 100 discount', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});
