import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements derived from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) is exported from src/index.ts
// R2  prices are dollars; result is exact integer cents
// R3  subtotal = sum over lines of unitPrice * quantity (exact)
// R4  discount is applied per line, before tax
// R5  each line has its own tax rate (default 0)
// R6  rounding is half up to the cent, per line, then lines are summed
// R7  discount is rounded half up per line
// R8  tax is rounded half up per line
// R9  invalid input throws RangeError (non-array items, bad lines, bad numbers)
// R10 unitPrice: finite, non-negative, at most 2 decimal places
// R11 quantity: non-negative integer
// R12 discountPercent: 0..100, default 0
// R13 taxRatePercent: 0..100, default 0, may have 2 decimals (e.g. 8.25)
// R14 empty items -> all zeros
// R15 results must be exact; cannot silently lose precision (overflow must throw)
// R16 total = subtotal - discount + tax

describe('calculateInvoice', () => {
  // R1
  it('is exported as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  // R2 / R3: exact cents, no float drift
  it('sums 0.10 x 3 exactly to 30 cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  // R3
  it('computes subtotal as unitPrice * quantity in cents', () => {
    const r = calculateInvoice([
      { unitPrice: 19.99, quantity: 3 },
      { unitPrice: 0.05, quantity: 7 },
    ]);
    expect(r.subtotalCents).toBe(5997 + 35);
  });

  // R14
  it('returns zeros for an empty items array', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // R12 default / R13 default / R16
  it('with no discount and no tax, total equals subtotal', () => {
    const r = calculateInvoice([{ unitPrice: 12.34, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 2468, discountCents: 0, taxCents: 0, totalCents: 2468 });
  });

  // R4: discount before tax
  it('applies discount before tax (100.00 at 10% off, 10% tax -> tax 9.00)', () => {
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.subtotalCents).toBe(10000);
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  // R5
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(100 + 200);
    expect(r.totalCents).toBe(2000 + 300);
  });

  // R13: two decimal tax rate
  it('supports tax rates with 2 decimals (8.25%)', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(825);
    expect(r.totalCents).toBe(10825);
  });

  // R6 / R8: half up on tax for a single line
  it('rounds line tax half up (0.05 at 10% -> 0.005 -> 1 cent)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(1);
  });

  // R6: rounding is per line, then summed (not on the invoice total)
  it('rounds tax per line before summing (two lines of 0.005 -> 2 cents, not 1)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  // R7: half up on discount
  it('rounds line discount half up (0.01 at 50% off -> 0.005 -> 1 cent)', () => {
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(0);
  });

  // R6: per-line rounding of discount then sum
  it('rounds discount per line before summing', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.01, quantity: 1 },
        { unitPrice: 0.01, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(2);
  });

  // R16: total identity
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 33.33, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 4.99, quantity: 11, taxRatePercent: 0 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  // R12 boundary
  it('accepts a 100% discount (total 0, tax 0)', () => {
    const r = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 9 }], { discountPercent: 100 });
    expect(r.discountCents).toBe(10000);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });

  // R11 boundary
  it('accepts quantity 0 as a zero line', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  // R10: unitPrice can be large but valid, must not be rejected
  it('accepts a valid large two-decimal price exactly (12345678.91 x 1)', () => {
    const r = calculateInvoice([{ unitPrice: 12345678.91, quantity: 1 }]);
    expect(r.subtotalCents).toBe(1234567891);
  });

  // R15: result that cannot be represented exactly must throw, not be silently wrong
  it('throws RangeError rather than returning an inexact result on overflow', () => {
    const huge = [{ unitPrice: 9e15, quantity: 10 }];
    expect(() => calculateInvoice(huge)).toThrow(RangeError);
  });

  // ---- Invalid input: R9 ----

  it('throws RangeError when items is not an array', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice(null, {})).toThrow(RangeError);
  });

  it('throws RangeError when a line is null', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice([null], {})).toThrow(RangeError);
  });

  // R10
  it('throws RangeError for negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for NaN unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for Infinity unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for a string unitPrice', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice([{ unitPrice: '9.99', quantity: 1 }])).toThrow(RangeError);
  });

  // R10: more than 2 decimal places is invalid per the type comment
  it('throws RangeError for unitPrice with 3 decimal places (1.005)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  // R11
  it('throws RangeError for fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('throws RangeError for negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('throws RangeError for NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  // R12
  it('throws RangeError for discountPercent above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('throws RangeError for negative discountPercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 })).toThrow(RangeError);
  });

  it('throws RangeError for discountPercent that is NaN', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  // R13
  it('throws RangeError for taxRatePercent above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  it('throws RangeError for negative taxRatePercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  // R9: explicit null is not "missing"; the type allows only number or undefined
  it('throws RangeError when taxRatePercent is null', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: null }])).toThrow(RangeError);
  });

  it('throws RangeError when discountPercent is null', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: null })).toThrow(RangeError);
  });

  // R9
  it('throws RangeError when options is null', () => {
    // @ts-expect-error testing invalid input
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], null)).toThrow(RangeError);
  });
});
