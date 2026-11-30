import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements from SPEC.md (explicit and implied):
// R1  calculateInvoice(items, options) exists and is exported.
// R2  Prices are dollars; result is exact whole cents.
// R3  Invoice discount applies to each line before tax.
// R4  Each line has its own tax rate (default 0).
// R5  Per line: round half up to the cent, then sum the lines (discount and tax).
// R6  Invalid input throws RangeError.
// R7  Options default: discountPercent 0 (0..100).
// R8  Empty item list is valid and yields zeros.
// R9  quantity is a non-negative integer; 0 is allowed.
// R10 unitPrice has at most 2 decimals and is non-negative.
// R11 Tax rates are in percent (8.25 means 8.25%) and must be 0..100.
// R12 total = subtotal - discount + tax.
// R13 Results must be exact (no silent float error); values that cannot be represented exactly are an error.

describe('basic totals (R1, R2, R7, R8, R12)', () => {
  it('exports calculateInvoice as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('computes subtotal for a single line in whole cents', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(inv.subtotalCents).toBe(2000);
  });

  it('defaults discount and tax to zero', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(inv.discountCents).toBe(0);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(2000);
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('total equals subtotal minus discount plus tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  it('quantity 0 yields zero for that line', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(inv).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('exact cents for decimal prices (no float drift)', () => {
    // 0.29 * 3 = 0.87 exactly; floats would be fragile here.
    const inv = calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(87);
  });

  it('accepts options object explicitly set to default', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 });
    expect(inv.totalCents).toBe(1000);
  });
});

describe('discount and tax ordering (R3, R4)', () => {
  it('applies discount before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; tax 10% of 90.00 = 9.00.
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(900);
    expect(inv.totalCents).toBe(9900);
  });

  it('each line uses its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 }, // tax 1000
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 }, // tax 500
    ]);
    expect(inv.taxCents).toBe(1500);
  });

  it('tax is charged on the discounted amount, not the gross', () => {
    // Gross 200.00, discount 50% -> 100.00, tax 20% -> 20.00.
    const inv = calculateInvoice(
      [{ unitPrice: 200, quantity: 1, taxRatePercent: 20 }],
      { discountPercent: 50 },
    );
    expect(inv.taxCents).toBe(2000);
  });

  it('applies 8.25% tax exactly', () => {
    const inv = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(825);
  });

  it('applies a fractional discount percentage exactly', () => {
    // 10.00 * 33.33% = 3.333 -> 3.33 -> 333 cents discount; net 667.
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 33.33 });
    expect(inv.discountCents).toBe(333);
    expect(inv.totalCents).toBe(667);
  });

  it('discount of 100% zeroes the line', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 50, quantity: 2, taxRatePercent: 10 }],
      { discountPercent: 100 },
    );
    expect(inv).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });
});

describe('rounding half up per line then sum (R5)', () => {
  it('rounds a half-cent tax up to the next cent', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents.
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(inv.taxCents).toBe(3);
    expect(inv.totalCents).toBe(8);
  });

  it('rounds a half-cent discount up to the next cent', () => {
    // 0.05 * 50% = 2.5 cents discount -> 3 cents; net 2 cents.
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });

  it('rounds each line before summing (not the aggregate)', () => {
    // Each line: 1 cent * 50% = 0.5 cents -> rounds to 1 cent each => 2 total.
    // Aggregate would be 1 cent (1 cent total * 50% = 0.5 -> 1), so this distinguishes the two.
    const inv = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(2);
  });

  it('per-line rounding of discount on multiple lines', () => {
    // Each line: 0.05 with 50% discount = 2.5 cents -> 3 each => 6 total discount.
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(6);
  });

  it('rounds half up, not half to even', () => {
    // 0.25 dollars * 10% = 2.5 cents -> 3 (banker's rounding would give 2).
    const inv = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(inv.taxCents).toBe(3);
  });
});

describe('invalid input throws RangeError (R6, R9, R10, R11)', () => {
  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects infinite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects a fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects a NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('rejects a string quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: '2' as unknown as number }])).toThrow(RangeError);
  });

  it('rejects discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('rejects negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects NaN discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects tax rate above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  it('rejects negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -0.5 }])).toThrow(RangeError);
  });

  it('rejects non-array items', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
  });

  it('rejects a null line item', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(RangeError);
  });

  it('rejects a null options object', () => {
    expect(() => calculateInvoice([], null as unknown as { discountPercent?: number })).toThrow(RangeError);
  });
});

describe('exactness limits (R13)', () => {
  it('throws RangeError rather than returning an inexact total beyond safe integers', () => {
    // 1e15 dollars * 1000 = 1e20 cents, not representable exactly as a JS number.
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1000 }])).toThrow(RangeError);
  });
});
