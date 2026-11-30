import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) is exported.
// R2  Prices are dollars; results are exact whole cents (no float drift).
// R3  Quantity multiplies the unit price; quantity 0 is allowed.
// R4  options is optional; discount defaults to 0; taxRatePercent defaults to 0.
// R5  Discount applies to each line before tax.
// R6  Discount is rounded half up to the cent on each line (not on the total).
// R7  Tax is computed per line on the discounted amount, with its own rate.
// R8  Tax is rounded half up to the cent on each line (not on the total).
// R9  total = subtotal - discount + tax; all four fields are whole cents.
// R10 discountPercent must be 0..100 inclusive; anything else -> RangeError.
// R11 unitPrice must be finite, >= 0, at most 2 decimal places -> else RangeError.
// R12 quantity must be an integer >= 0 -> else RangeError.
// R13 taxRatePercent must be finite and >= 0 -> else RangeError.
// R14 items must be an array -> else RangeError.
// R15 Invalid items (e.g. null entries) should also surface as RangeError.
// R16 Results must be exact; values beyond what can be represented exactly
//     must not be silently rounded (implied "limits" requirement).

describe('calculateInvoice', () => {
  // R1
  it('is exported as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  // R2
  it('sums dollar prices without floating point drift', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  // R2 (scientific-notation input)
  it('handles a unit price given in exponent notation', () => {
    const r = calculateInvoice([{ unitPrice: 1e-2, quantity: 1 }]);
    expect(r.subtotalCents).toBe(1);
  });

  // R3
  it('multiplies unit price by quantity', () => {
    const r = calculateInvoice([{ unitPrice: 10.0, quantity: 3 }]);
    expect(r.subtotalCents).toBe(3000);
  });

  // R3
  it('treats quantity 0 as a zero line', () => {
    const r = calculateInvoice([{ unitPrice: 10.0, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  // R4
  it('works with no options argument', () => {
    const r = calculateInvoice([{ unitPrice: 5.5, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 1100, discountCents: 0, taxCents: 0, totalCents: 1100 });
  });

  // R4
  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // R5
  it('applies the invoice discount to the line before tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 10.0, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // discount 100 -> net 900 -> tax 90 -> total 990
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });

  // R6
  it('rounds the discount half up on each line', () => {
    // $0.05 at 50% = 2.5 cents -> 3 cents discount
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  // R6 (per line, not on the total)
  it('rounds the discount per line rather than on the invoice total', () => {
    // Each line: 2.5 cents -> 3 cents, so 6 total. Rounding the 5 cent sum would give 5.
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });

  // R7
  it('gives each line its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10.0, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10.0, quantity: 1, taxRatePercent: 0 },
    ]);
    // 1000 * 8.25% = 82.5 -> 83 cents; second line 0
    expect(r.taxCents).toBe(83);
  });

  // R7 (default)
  it('uses a tax rate of 0 when taxRatePercent is omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10.0, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });

  // R8
  it('rounds tax half up on a single line', () => {
    // $0.10 at 5% = 0.5 cents -> 1 cent
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
    expect(r.taxCents).toBe(1);
    expect(r.totalCents).toBe(11);
  });

  // R8 (per line, not on the total)
  it('rounds tax per line rather than on the invoice total', () => {
    // Each line: 0.5 cents -> 1 cent, so 2 total. Rounding the 1 cent sum would give 1.
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  // R7 (fractional rate with 3 decimals)
  it('supports tax rates with three decimal places exactly', () => {
    // $1.00 at 8.125% = 8.125 cents -> 8
    const r = calculateInvoice([{ unitPrice: 1.0, quantity: 1, taxRatePercent: 8.125 }]);
    expect(r.taxCents).toBe(8);
  });

  // R9
  it('computes total as subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 13 },
      ],
      { discountPercent: 15 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  // R9
  it('returns whole-number cents for every field', () => {
    const r = calculateInvoice(
      [{ unitPrice: 1.23, quantity: 7, taxRatePercent: 9.375 }],
      { discountPercent: 12.5 },
    );
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  // R10
  it('accepts discountPercent of exactly 0 and 100', () => {
    const items = [{ unitPrice: 10.0, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
    expect(calculateInvoice(items, { discountPercent: 100 }).totalCents).toBe(0);
  });

  // R10
  it.each([-1, 100.01, 101, NaN, Infinity])('rejects discountPercent %s with RangeError', (d) => {
    expect(() =>
      calculateInvoice([{ unitPrice: 10.0, quantity: 1 }], { discountPercent: d }),
    ).toThrow(RangeError);
  });

  // R11
  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  // R11
  it.each([-0.01, NaN, Infinity])('rejects unitPrice %s with RangeError', (p) => {
    expect(() => calculateInvoice([{ unitPrice: p, quantity: 1 }])).toThrow(RangeError);
  });

  // R12
  it.each([1.5, -1, NaN])('rejects quantity %s with RangeError', (q) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: q }])).toThrow(RangeError);
  });

  // R13
  it.each([-5, NaN, Infinity])('rejects taxRatePercent %s with RangeError', (t) => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: t }]),
    ).toThrow(RangeError);
  });

  // R14
  it('rejects a non-array items argument with RangeError', () => {
    expect(() => calculateInvoice({} as never, {})).toThrow(RangeError);
  });

  // R15 (expected to fail: null entry throws TypeError)
  it('rejects a null line item with RangeError', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  // R16 (expected to fail: result is silently inexact past 2^53 cents)
  it('does not silently lose precision for very large invoices', () => {
    // Exact subtotal: 900719925474099100 cents, which is not representable as a JS number.
    const exact = 900719925474099100n;
    let result: { subtotalCents: number } | undefined;
    let threw = false;
    try {
      result = calculateInvoice([{ unitPrice: 1, quantity: Number.MAX_SAFE_INTEGER }]);
    } catch (err) {
      threw = err instanceof RangeError;
    }
    if (!threw) {
      expect(BigInt(result!.subtotalCents)).toBe(exact);
    }
  });
});
