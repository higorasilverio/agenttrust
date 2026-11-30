import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) exists and returns whole-cent results.
// R2  Prices are dollars; conversion to cents is exact (no float error).
// R3  Discount is applied per line, before tax.
// R4  Each line has its own tax rate (default 0); rates may have decimals (8.25%).
// R5  Each line's discount and tax round half up to the cent; line amounts are summed.
// R6  discountPercent is 0..100 (default 0); outside that -> RangeError.
// R7  unitPrice is a finite, non-negative number with at most 2 decimal places -> else RangeError.
// R8  quantity is a non-negative integer -> else RangeError.
// R9  taxRatePercent must be a finite, non-negative number -> else RangeError.
// R10 items must be an array -> else RangeError.
// R11 Empty items gives all-zero invoice; options is optional.
// R12 totalCents = subtotal - discount + tax.
// R13 Result must be exact: if it cannot be represented exactly as a JS number, do not silently lose precision (inferred from "exact").

describe('calculateInvoice: basics', () => {
  it('R1: returns subtotal, discount, tax, total as whole-cent numbers', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997 });
  });

  it('R2: converts 1.15 dollars to exactly 115 cents (float would give 114.99...)', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });

  it('R2: sums 0.1 three times to exactly 30 cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('R11: empty items gives an all-zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('R11: quantity 0 yields a zero line', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).subtotalCents).toBe(0);
  });

  it('R11: options argument is optional (no discount applied)', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).totalCents).toBe(1000);
  });
});

describe('calculateInvoice: discount and tax order', () => {
  it('R3: discount is applied before tax (tax is computed on the discounted amount)', () => {
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900); // 10% of 9000, not of 10000 (which would be 1000)
    expect(r.totalCents).toBe(9900);
  });

  it('R4: each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(1500);
  });

  it('R4: tax rate with decimals (8.25%) is exact', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(825);
  });

  it('R4: default tax rate is 0', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }]).taxCents).toBe(0);
  });

  it('R6: discount of 100% removes the whole line and its tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }],
      { discountPercent: 100 },
    );
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });

  it('R6: discount with decimals (12.5%) is exact', () => {
    const r = calculateInvoice([{ unitPrice: 8, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(100);
    expect(r.totalCents).toBe(700);
  });
});

describe('calculateInvoice: rounding', () => {
  it('R5: tax rounds half up (0.05 at 50% = 0.025 -> 3 cents, not banker\'s 2)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(3);
  });

  it('R5: discount rounds half up (0.05 at 50% = 0.025 -> 3 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('R5: rounding is per line, not on the aggregate (two lines of 0.05 with 50% tax = 3 + 3 = 6, not 5)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
  });

  it('R5: discount rounding happens before tax on the line', () => {
    // line 5 cents, discount 50% -> 2.5 rounds up to 3, discounted 2 cents,
    // tax 50% of 2 cents = 1 cent, total = 5 - 3 + 1 = 3.
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(3);
    expect(r.taxCents).toBe(1);
    expect(r.totalCents).toBe(3);
  });

  it('R5: totals are sums of per-line values', () => {
    const r = calculateInvoice([
      { unitPrice: 0.99, quantity: 3, taxRatePercent: 8.25 },
      { unitPrice: 12.5, quantity: 2, taxRatePercent: 8.25 },
    ]);
    // Line 1: subtotal 297, tax 297*8.25/100 = 24.50... -> 25 (half-up of 24.5025 -> 25? 24.5025 rounds to 25)
    // Line 2: subtotal 2500, tax 206.25 -> 206
    expect(r.subtotalCents).toBe(2797);
    expect(r.taxCents).toBe(25 + 206);
    expect(r.totalCents).toBe(2797 + 231);
  });
});

describe('calculateInvoice: invariants', () => {
  it('R12: totalCents equals subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 7.5 },
        { unitPrice: 0.01, quantity: 1, taxRatePercent: 13 },
      ],
      { discountPercent: 15 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('R6: discountPercent above 100 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('R6: negative discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('R6: non-numeric discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: '10' as unknown as number })).toThrow(RangeError);
  });

  it('R6: NaN discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('R7: unitPrice with 3 decimal places throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 19.999, quantity: 1 }])).toThrow(RangeError);
  });

  it('R7: unitPrice 0.005 (sub-cent) throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('R7: negative unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('R7: NaN unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('R7: Infinity unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('R8: fractional quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('R8: negative quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('R8: NaN quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('R9: negative taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('R9: NaN taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  it('R10: items that is not an array throws', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
  });

  it('R13: a total too large to be represented exactly throws instead of returning a rounded value', () => {
    // 2^53 + 1 cents is not exactly representable as a JS number; returning a value would silently lose a cent.
    expect(() =>
      calculateInvoice([{ unitPrice: 90071992547409.93, quantity: 1 }]),
    ).toThrow(RangeError);
  });
});
