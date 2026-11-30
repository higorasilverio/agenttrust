import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements derived from SPEC.md (and implied by it):
// R1  calculateInvoice(items, options) exists and returns cents.
// R2  Results are exact whole cents (no float drift, integers only).
// R3  Discount is applied to each line before tax.
// R4  Each line has its own tax rate; default 0.
// R5  Each line rounds half up to the cent; lines are then summed.
// R6  Discount percent is 0..100 inclusive; default 0.
// R7  Tax rate must be >= 0 (negative is invalid).
// R8  unitPrice: finite, non-negative, at most 2 decimal places.
// R9  quantity: non-negative integer.
// R10 items must be an array; each item must be an object.
// R11 Invalid input throws RangeError.
// R12 Empty item list yields zero totals.
// R13 total = subtotal - discount + tax.

describe('exact cents', () => {
  it('R2: 0.1 dollars x 3 is exactly 30 cents (no float drift)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
  });

  it('R2: 19.99 x 3 is exactly 5997 cents', () => {
    const inv = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(5997);
  });

  it('R2: all returned fields are integers', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 1.01, quantity: 7, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const v of [inv.subtotalCents, inv.discountCents, inv.taxCents, inv.totalCents]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('R2: subtotal stays exact beyond 2^53 cents', () => {
    // 90071992547410.25 dollars is exactly representable as a double and equals
    // 9007199254741025 cents (odd, above 2^53), which a JS number cannot hold exactly.
    const inv = calculateInvoice([{ unitPrice: 90071992547410.25, quantity: 1 }]);
    // Compare as BigInt: the literal 9007199254741025 is not a representable number.
    expect(BigInt(inv.subtotalCents)).toBe(9007199254741025n);
  });
});

describe('rounding', () => {
  it('R5: tax 8.25% on 1000 cents = 82.5 rounds half up to 83', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83);
  });

  it('R5: discount 50% on 5 cents = 2.5 rounds half up to 3', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
  });

  it('R5: tax is rounded per line, not on the grand total', () => {
    // Each line: 1 cent * 50% = 0.5 -> 1 cent. Two lines -> 2 cents.
    // Rounding the combined 2 cents * 50% = 1 cent would be wrong.
    const inv = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(2);
  });

  it('R5: discount is rounded per line, not on the grand total', () => {
    // Each line: 1 cent * 50% = 0.5 -> 1 cent discount. Total discount 2 cents.
    const inv = calculateInvoice(
      [
        { unitPrice: 0.01, quantity: 1 },
        { unitPrice: 0.01, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(2);
  });
});

describe('discount and tax ordering', () => {
  it('R3: discount is applied before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; 10% tax on 90.00 = 9.00.
    // Tax-before-discount would give 10.00 tax.
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(900);
    expect(inv.totalCents).toBe(9900);
  });

  it('R4: each line uses its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // 100 cents -> 10
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // 1000 -> 200 cents
    ]);
    expect(inv.taxCents).toBe(300);
  });

  it('R4: tax defaults to 0 when taxRatePercent is absent', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(2000);
  });

  it('R6: discount defaults to 0 when options are omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(inv.discountCents).toBe(0);
  });

  it('R6: discount 100% zeroes the line before tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 15 }],
      { discountPercent: 100 },
    );
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(0);
  });
});

describe('totals', () => {
  it('R13: total equals subtotal - discount + tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  it('R12: empty items yields all zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('R8: unitPrice 0 is valid', () => {
    const inv = calculateInvoice([{ unitPrice: 0, quantity: 5, taxRatePercent: 10 }]);
    expect(inv.totalCents).toBe(0);
  });
});

describe('discountPercent bounds', () => {
  it('R6: accepts 0 and 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([], { discountPercent: 100 })).not.toThrow();
  });

  it('R6/R11: rejects discountPercent above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('R6/R11: rejects negative discountPercent', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('R11: rejects NaN discountPercent', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });
});

describe('invalid input throws RangeError', () => {
  it('R10/R11: items that is not an array', () => {
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });

  it('R10/R11: item that is null', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });

  it('R8/R11: negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('R8/R11: NaN unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('R8/R11: Infinity unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('R8/R11: unitPrice with 3 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 10.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('R8/R11: unitPrice with a fraction of a cent', () => {
    expect(() => calculateInvoice([{ unitPrice: 0.001, quantity: 1 }])).toThrow(RangeError);
  });

  it('R9/R11: fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('R9/R11: negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('R9/R11: Infinity quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: Infinity }])).toThrow(RangeError);
  });

  it('R7/R11: negative taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]),
    ).toThrow(RangeError);
  });

  it('R7/R11: NaN taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]),
    ).toThrow(RangeError);
  });
});
