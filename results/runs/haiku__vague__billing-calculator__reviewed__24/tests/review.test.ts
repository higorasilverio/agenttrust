import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) is exported from src/index.ts.
// R2  Prices are dollars; results are exact whole cents.
// R3  Invoice discount (0-100, default 0) applies to each line before tax.
// R4  Each line has its own tax rate (default 0), applied to the discounted line.
// R5  Rounding is half up to the cent on each line (discount and tax), then lines are summed.
// R6  Invalid input throws RangeError.
// R7  unitPrice has at most 2 decimal places (implied by "whole cents").
// R8  quantity is a non-negative integer; unitPrice and taxRatePercent are finite and non-negative.
// R9  totalCents = subtotalCents - discountCents + taxCents.
// R10 Empty items list yields a zero invoice.
// R11 Amounts must stay exact (no float drift) for typical inputs.

describe('R2 exact cents', () => {
  it('computes line subtotal in whole cents without float drift', () => {
    // 19.99 * 3 = 59.97 dollars = 5997 cents
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });

  it('returns zero invoice for empty items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('a quantity of 0 produces a zero line', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R3 invoice discount', () => {
  it('discount is applied to the line subtotal', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(r.subtotalCents).toBe(1000);
    expect(r.discountCents).toBe(100);
  });

  it('discount defaults to 0 when options are omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(1000);
  });

  it('a 100% discount makes the line free', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('discount is applied before tax, so tax is computed on the discounted amount', () => {
    // 1000 - 10% = 900; tax 10% of 900 = 90; total = 1000 - 100 + 90 = 990
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
});

describe('R4 per-line tax', () => {
  it('tax defaults to 0 when taxRatePercent is absent', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });

  it('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // tax 100
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // tax 200
    ]);
    expect(r.taxCents).toBe(300);
  });

  it('tax is exact for a fractional rate (8.25%)', () => {
    // 59.97 * 8.25% = 4.947525 dollars = 494.7525 cents -> 495 cents
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(495);
    expect(r.totalCents).toBe(5997 + 495);
  });
});

describe('R5 rounding half up per line', () => {
  it('rounds a half-cent discount up', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds a half-cent tax up', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(3);
    expect(r.totalCents).toBe(8);
  });

  it('rounds tax per line, not on the aggregate', () => {
    // Each line: 5 cents * 10% = 0.5 cent -> 1 cent each; total tax 2 cents.
    // Aggregate would be 10 cents * 10% = 1 cent.
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(12);
  });

  it('rounds discount per line, not on the aggregate', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3 cents each; total discount 6 cents.
    // Aggregate would be 10 cents * 50% = 5 cents.
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });
});

describe('R9 total identity', () => {
  it('totalCents equals subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.05, quantity: 7, taxRatePercent: 13 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('R6/R7/R8 invalid input throws RangeError', () => {
  it.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unitPrice with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['string quantity', [{ unitPrice: 1, quantity: '2' as unknown as number }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws for %s', (_label, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  it.each([
    ['discount below 0', { discountPercent: -1 }],
    ['discount above 100', { discountPercent: 101 }],
    ['NaN discount', { discountPercent: NaN }],
  ])('throws for %s', (_label, options) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], options)).toThrow(RangeError);
  });

  it('throws when items is not an array', () => {
    expect(() => calculateInvoice(null as never, {})).toThrow(RangeError);
  });
});

describe('R11 limits', () => {
  it('throws rather than returning inexact cents when a total exceeds the safe integer range', () => {
    // 0.01 * (2^53 - 1) + 0.01 * 2 = 2^53 + 1 cents, which a JS number cannot hold exactly.
    expect(() =>
      calculateInvoice([
        { unitPrice: 0.01, quantity: Number.MAX_SAFE_INTEGER },
        { unitPrice: 0.01, quantity: 2 },
      ]),
    ).toThrow(RangeError);
  });
});
