import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

// Helper: cast loosely-typed invalid inputs without changing the code under test.
const bad = (v: unknown) => v as never;

describe('calculateInvoice: result shape and defaults', () => {
  it('returns subtotalCents, discountCents, taxCents and totalCents', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(r).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
  });

  it('returns whole-number cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3, taxRatePercent: 7.5 }], {
      discountPercent: 3.3,
    });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('returns all zeros for an empty items array', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('defaults discount to 0 when options are omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
  });

  it('defaults tax rate to 0 when taxRatePercent is omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });

  it('a zero quantity line contributes nothing', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('calculateInvoice: exact arithmetic', () => {
  it('gives exact cents for 0.1 dollars x 3 (no float drift)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
  });

  it('multiplies unit price by quantity in cents', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 3 }]);
    expect(r.subtotalCents).toBe(3000);
    expect(r.totalCents).toBe(3000);
  });

  it('total equals subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 5.5, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('calculateInvoice: rounding half up', () => {
  it('rounds tax of 82.5 cents up to 83 (10.00 at 8.25% is 82.5 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
  });

  it('rounds exact .5 up, not to even (0.25 at 10% = 2.5 cents -> 3)', () => {
    const r = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(3);
  });

  it('rounds a half-cent discount up (0.05 at 50% off = 2.5 cents -> 3)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
  });

  it('rounds each line to the cent before summing tax', () => {
    // Each line's tax is 2.5 cents -> rounds to 3 per line, so the total is 6.
    // Summing before rounding would give 5.
    const line: LineItem = { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 };
    const r = calculateInvoice([line, line]);
    expect(r.taxCents).toBe(6);
  });

  it('rounds each line discount to the cent before summing', () => {
    const line: LineItem = { unitPrice: 0.05, quantity: 1 };
    const r = calculateInvoice([line, line], { discountPercent: 50 });
    expect(r.discountCents).toBe(6);
  });
});

describe('calculateInvoice: discount and tax rules', () => {
  it('applies the discount before tax', () => {
    // 100.00 with 10% off -> 90.00 net; 10% tax on 90.00 = 9.00
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('uses each line\'s own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(100 + 100);
  });

  it('accepts a 100% discount, producing zero tax and total', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8 }], {
      discountPercent: 100,
    });
    expect(r.discountCents).toBe(2000);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });

  it('accepts a 0% discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 });
    expect(r.discountCents).toBe(0);
  });

  it('supports fractional percent discounts (12.5% off 10.00 = 125 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(125);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects an infinite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price given as a string', () => {
    expect(() => calculateInvoice([{ unitPrice: bad('10.00'), quantity: 1 }])).toThrow(RangeError);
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

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('rejects a negative discount', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('rejects an infinite tax rate', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
    ).toThrow(RangeError);
  });

  it('rejects items that is not an array', () => {
    expect(() => calculateInvoice(bad({ unitPrice: 1, quantity: 1 }))).toThrow(RangeError);
  });

  it('rejects a null entry in items', () => {
    expect(() => calculateInvoice([bad(null)])).toThrow(RangeError);
  });

  it('rejects null options with RangeError (not TypeError)', () => {
    expect(() => calculateInvoice([], bad(null))).toThrow(RangeError);
  });

  it('rejects a null taxRatePercent (type is number | undefined)', () => {
    expect(() =>
      calculateInvoice([bad({ unitPrice: 1, quantity: 1, taxRatePercent: null })]),
    ).toThrow(RangeError);
  });
});

describe('calculateInvoice: limits', () => {
  it('never returns silently inexact cents for huge totals (exact or RangeError)', () => {
    // 9007199254740991 units at $1.00 = 900719925474099100 cents, beyond Number's safe range.
    // Returning a rounded Number here would be wrong for an "exact whole cents" ticket.
    const run = () =>
      calculateInvoice([{ unitPrice: 1, quantity: Number.MAX_SAFE_INTEGER }]);
    let ok = true;
    try {
      const r = run();
      ok = Number.isSafeInteger(r.subtotalCents) && Number.isSafeInteger(r.totalCents);
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      ok = true;
    }
    expect(ok).toBe(true);
  });
});
