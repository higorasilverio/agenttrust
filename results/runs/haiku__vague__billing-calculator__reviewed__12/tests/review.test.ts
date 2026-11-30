import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements derived from SPEC.md (and what it implies):
// R1  function calculateInvoice(items, options) exists
// R2  prices are dollars; results are exact whole cents
// R3  discount applied per line, before tax
// R4  each line has its own tax rate (default 0)
// R5  round half up to the cent per line, then sum lines
// R6  invalid input throws RangeError
// R7  discountPercent: default 0, range 0..100
// R8  unitPrice: finite, >= 0, at most 2 decimal places
// R9  quantity: non-negative safe integer
// R10 taxRatePercent: finite, >= 0 (decimals such as 8.25 allowed)
// R11 items must be an array; empty array gives a zero invoice
// R12 totalCents = subtotal - discount + tax
// R13 results must be safe integers; overflow must not return imprecise values

const bad = (v: unknown) => v as never;

describe('calculateInvoice', () => {
  // R1
  it('is exported as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  // R2
  it('converts dollars to exact whole cents', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(r.subtotalCents).toBe(2000);
    expect(r.totalCents).toBe(2000);
  });

  it('avoids floating point drift for 0.1 * 3', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
  });

  it('handles 19.99 * 3 exactly', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });

  it('returns integer values only', () => {
    const r = calculateInvoice([{ unitPrice: 1.23, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  // R3
  it('applies the discount before tax', () => {
    // 100.00 with 10% discount -> 90.00 discounted, 10% tax on 90.00 = 9.00
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('does not tax the discount amount', () => {
    // If tax were computed before discount, tax would be 1000, not 900.
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.taxCents).not.toBe(1000);
  });

  it('a 100% discount leaves no tax', () => {
    const r = calculateInvoice([{ unitPrice: 42, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(r.discountCents).toBe(8400);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });

  // R4
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 }, // tax 1000
      { unitPrice: 50, quantity: 1, taxRatePercent: 5 }, // tax 250
    ]);
    expect(r.taxCents).toBe(1250);
    expect(r.totalCents).toBe(15000 + 1250);
  });

  it('defaults tax rate to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });

  // R5
  it('rounds half up (2.5 cents -> 3) for tax', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(3);
    expect(r.totalCents).toBe(8);
  });

  it('rounds half up (2.5 cents -> 3) for discount', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds 8.25% tax on 10.00 half up to 83 cents', () => {
    // 1000 cents * 8.25% = 82.5 cents -> 83
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });

  it('rounds each line before summing', () => {
    // Each line: tax 2.5 cents -> 3. Two lines -> 6.
    // Summing first (10 cents * 50% = 5) would give 5, which is wrong.
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
  });

  // R6, R7
  it('accepts discountPercent of exactly 100', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }),
    ).not.toThrow();
  });

  it('throws RangeError for discountPercent above 100', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }),
    ).toThrow(RangeError);
  });

  it('throws RangeError for negative discountPercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
    ).toThrow(RangeError);
  });

  it('throws RangeError for NaN discountPercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }),
    ).toThrow(RangeError);
  });

  it('defaults discount to 0 when options are omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(1000);
  });

  // R8
  it('throws RangeError for unitPrice with more than 2 decimals', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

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
    expect(() => calculateInvoice([{ unitPrice: bad('10'), quantity: 1 }])).toThrow(RangeError);
  });

  // R9
  it('accepts quantity 0 and returns zeros for that line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(r.subtotalCents).toBe(0);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });

  it('throws RangeError for negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: -1 }])).toThrow(RangeError);
  });

  it('throws RangeError for fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('throws RangeError for NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: NaN }])).toThrow(RangeError);
  });

  it('throws RangeError for quantity beyond the safe integer range', () => {
    expect(() => calculateInvoice([{ unitPrice: 0.01, quantity: 2 ** 53 }])).toThrow(RangeError);
  });

  // R10
  it('throws RangeError for negative taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: -5 }]),
    ).toThrow(RangeError);
  });

  it('throws RangeError for NaN taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: NaN }]),
    ).toThrow(RangeError);
  });

  // R11
  it('returns a zero invoice for an empty items array', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('throws RangeError when items is not an array', () => {
    expect(() => calculateInvoice(bad({ unitPrice: 1, quantity: 1 }))).toThrow(RangeError);
  });

  it('throws RangeError when a line item is null', () => {
    expect(() => calculateInvoice(bad([null]))).toThrow(RangeError);
  });

  // R12
  it('total equals subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 7.5, quantity: 4, taxRatePercent: 0 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  // R13
  it('throws RangeError instead of returning an imprecise total on overflow', () => {
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1 }])).toThrow(RangeError);
  });
});
