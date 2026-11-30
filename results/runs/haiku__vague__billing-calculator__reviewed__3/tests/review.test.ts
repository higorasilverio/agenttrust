import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md (explicit and implied):
// R1  calculateInvoice(items, options) exists and returns whole-cent integers.
// R2  Prices are dollars with at most 2 decimals; more decimals is invalid.
// R3  Discount is applied to each line before tax.
// R4  Each line has its own tax rate; default 0.
// R5  Rounding is half up to the cent on each line, then lines are summed.
// R6  Invalid input throws RangeError (not TypeError or silent acceptance).
// R7  discountPercent is in [0, 100]; default 0.
// R8  Quantity is a non-negative integer; unit price and tax rate are non-negative.
// R9  Empty items gives an all-zero invoice.
// R10 Results must be exact (no silent precision loss).

describe('R1 basic shape and totals', () => {
  it('returns subtotal, discount, tax and total as whole cents', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(inv).toEqual({ subtotalCents: 3000, discountCents: 300, taxCents: 223, totalCents: 2923 });
  });

  it('returns integers', () => {
    const inv = calculateInvoice([{ unitPrice: 0.99, quantity: 7, taxRatePercent: 7 }]);
    for (const v of Object.values(inv)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('R9 empty input', () => {
  it('empty items gives all zeros', () => {
    expect(calculateInvoice([], { discountPercent: 15 })).toEqual({
      subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0,
    });
  });
});

describe('R2 price precision', () => {
  it('accepts prices with 2 decimal places exactly', () => {
    const inv = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(5997);
  });

  it('rejects a price with 3 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('R3 discount applied before tax', () => {
  it('taxes the discounted amount, not the list amount', () => {
    // 100 - 10% = 90; tax 10% on 90 = 9; total 99.
    const inv = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(900);
    expect(inv.totalCents).toBe(9900);
  });
});

describe('R4 per-line tax rates', () => {
  it('uses each line own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(50 + 100);
  });

  it('defaults tax rate to 0 when omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('R5 half-up rounding per line, then sum', () => {
  it('rounds a half-cent tax up', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(3);
  });

  it('rounds a half-cent discount up', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(3);
  });

  it('rounds each line before summing (not after)', () => {
    // Each line tax is 2.5 cents -> 3 each, total 6. Aggregate would give 5.
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
  });
});

describe('R6/R8 invalid input throws RangeError', () => {
  it('items not an array', () => {
    expect(() => calculateInvoice({} as any)).toThrow(RangeError);
  });

  it('negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('Infinity unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('string unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: '5' as any, quantity: 1 }])).toThrow(RangeError);
  });

  it('negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('null item in items array', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });

  it('null options object', () => {
    expect(() => calculateInvoice([], null as any)).toThrow(RangeError);
  });
});

describe('R7 discount range', () => {
  it('discount below 0 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('discount above 100 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('discount NaN throws', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('discount of exactly 0 and 100 are accepted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 0 }).totalCents).toBe(1100);
    const full = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(full.totalCents).toBe(0);
    expect(full.taxCents).toBe(0);
  });
});

describe('R8 boundary valid values', () => {
  it('quantity 0 and unit price 0 are accepted', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 5 }, { unitPrice: 3, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('R10 exactness for large amounts', () => {
  it('does not silently lose precision above Number.MAX_SAFE_INTEGER cents', () => {
    // 90071992547409.93 dollars = 9007199254740993 cents, which is above Number.MAX_SAFE_INTEGER.
    // The return type is number, so the exact value cannot be returned; the only exact-safe
    // behavior is to throw RangeError. Returning a rounded number silently is a bug.
    expect(() => calculateInvoice([{ unitPrice: 90071992547409.93, quantity: 1 }])).toThrow(RangeError);
  });
});
