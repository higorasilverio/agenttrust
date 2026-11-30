import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md (and implied by it):
// R1  Export calculateInvoice(items, options).
// R2  Prices are dollars; result is exact whole cents (no float drift).
// R3  Discount applies to each line before tax.
// R4  Each line has its own tax rate; default 0.
// R5  Round half up to the cent on each line, then sum lines.
// R6  Invalid input throws RangeError.
// Implied: discount in [0,100]; tax >= 0; quantity non-negative integer;
// unitPrice at most 2 decimals and non-negative; empty items -> zeros;
// options optional; total = subtotal - discount + tax; limits on size.

describe('R1 API', () => {
  it('exports calculateInvoice as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('works when options is omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv.totalCents).toBe(1000);
  });
});

describe('R2 exact cents', () => {
  it('computes 0.1 * 3 as exactly 30 cents', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
    expect(inv.totalCents).toBe(30);
  });

  it('returns integer cents for every field', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const v of [inv.subtotalCents, inv.discountCents, inv.taxCents, inv.totalCents]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('computes subtotal of 19.99 x 3 as 5997 cents', () => {
    const inv = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(5997);
  });
});

describe('R3 discount before tax', () => {
  it('taxes the discounted line, not the gross line', () => {
    // 100.00 with 10% off -> 90.00 net; 10% tax on 90.00 = 9.00
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv.subtotalCents).toBe(10000);
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(900);
    expect(inv.totalCents).toBe(9900);
  });

  it('applies fractional discount percentages exactly', () => {
    // 3.00 with 33.33% off = 0.9999 -> rounds to 100 cents discount
    const inv = calculateInvoice([{ unitPrice: 3, quantity: 1 }], { discountPercent: 33.33 });
    expect(inv.discountCents).toBe(100);
    expect(inv.totalCents).toBe(200);
  });
});

describe('R4 per-line tax rates', () => {
  it('applies each line its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // 1.00 tax
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // 2.00 tax
    ]);
    expect(inv.taxCents).toBe(300);
    expect(inv.totalCents).toBe(2300);
  });

  it('defaults tax to 0 when taxRatePercent is omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv.taxCents).toBe(0);
  });

  it('supports tax rates with two decimals (8.25%)', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents with half-up
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83);
    expect(inv.totalCents).toBe(1083);
  });
});

describe('R5 per-line half-up rounding', () => {
  it('rounds a half-cent tax up', () => {
    // 0.05 at 50% = 0.025 -> 2.5 cents -> 3 cents
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(inv.taxCents).toBe(3);
  });

  it('rounds each line before summing (not after)', () => {
    // Each line tax is 2.5 cents -> 3 each; summed = 6. Rounding the total once would give 5.
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
  });

  it('rounds a half-cent discount up', () => {
    // 0.01 at 50% off = 0.005 -> rounds to 1 cent
    const inv = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(1);
    expect(inv.totalCents).toBe(0);
  });
});

describe('R6 invalid input throws RangeError', () => {
  it('rejects a price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects Infinity unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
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

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('rejects a NaN tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('rejects a negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects non-array items', () => {
    expect(() => calculateInvoice({} as never, {})).toThrow(RangeError);
  });

  it('rejects a null line item', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  it('rejects a sparse array hole instead of silently skipping it', () => {
    // eslint-disable-next-line no-sparse-arrays
    const items = [, { unitPrice: 1, quantity: 1 }] as never;
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it('rejects a total that cannot be represented exactly', () => {
    // 1e15 dollars * 1000 = 1e20 cents, beyond Number.MAX_SAFE_INTEGER
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1000 }])).toThrow(RangeError);
  });
});

describe('edge cases', () => {
  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('treats quantity 0 as a zero line', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(inv.totalCents).toBe(0);
  });

  it('accepts discountPercent of exactly 100', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(0);
  });

  it('total equals subtotal - discount + tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 5 },
      ],
      { discountPercent: 15 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });
});
