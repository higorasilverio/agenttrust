import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) is exported from src/index.ts.
// R2  Prices are dollars; results are exact whole cents.
// R3  Invoice discount is applied per line, before tax.
// R4  Each line has its own tax rate (default 0).
// R5  Each line is rounded half up to the cent, then lines are summed.
// R6  Invalid input throws RangeError.
// R7  discountPercent is 0..100 inclusive (default 0).
// R8  unitPrice has at most 2 decimal places.
// R9  totalCents = subtotalCents - discountCents + taxCents.
// R10 Empty invoices are valid and produce zeros.
// R11 Decimal inputs (e.g. 4.35, 8.25) are treated exactly, not as binary floats.

describe('calculateInvoice: basic totals (R1, R2, R9, R10)', () => {
  it('is a function exported from src/index.ts', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('returns subtotal in whole cents for a single line', () => {
    const inv = calculateInvoice([{ unitPrice: 10.5, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(3150);
  });

  it('total equals subtotal when there is no discount and no tax', () => {
    const inv = calculateInvoice([{ unitPrice: 10.5, quantity: 3 }]);
    expect(inv.totalCents).toBe(3150);
  });

  it('returns all-zero invoice for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('a zero quantity line contributes nothing', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 20 }]);
    expect(inv.subtotalCents).toBe(0);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(0);
  });

  it('a zero unit price line contributes nothing', () => {
    const inv = calculateInvoice([{ unitPrice: 0, quantity: 5, taxRatePercent: 20 }]);
    expect(inv.totalCents).toBe(0);
  });

  it('totalCents equals subtotalCents - discountCents + taxCents', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.07, quantity: 11, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  it('options argument is optional (defaults: no discount)', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv.discountCents).toBe(0);
    expect(inv.totalCents).toBe(1000);
  });
});

describe('calculateInvoice: discount applied before tax (R3, R7)', () => {
  it('discount reduces the line before tax is computed', () => {
    // 100.00 with 50% discount -> 50.00 net; 10% tax on 50.00 -> 5.00
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(5000);
    expect(inv.taxCents).toBe(500);
    expect(inv.totalCents).toBe(5500);
  });

  it('a 100% discount produces zero tax and zero total', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 42, quantity: 2, taxRatePercent: 20 }],
      { discountPercent: 100 },
    );
    expect(inv.discountCents).toBe(8400);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(0);
  });

  it('a 0% discount behaves as no discount', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 0 },
    );
    expect(inv.discountCents).toBe(0);
    expect(inv.totalCents).toBe(1100);
  });
});

describe('calculateInvoice: per-line tax rates (R4)', () => {
  it('each line uses its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(50 + 100);
    expect(inv.totalCents).toBe(2000 + 150);
  });

  it('a line without taxRatePercent has zero tax', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv.taxCents).toBe(0);
  });
});

describe('calculateInvoice: rounding half up per line (R5)', () => {
  it('rounds a half-cent tax up', () => {
    // 0.05 with 50% tax -> tax is 2.5 cents -> 3 cents
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(inv.taxCents).toBe(3);
    expect(inv.totalCents).toBe(8);
  });

  it('rounds each line separately, then sums (not the total once)', () => {
    // Each line: tax 2.5 -> 3, so the sum is 6. Rounding the aggregate would give 5.
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
  });

  it('rounds a half-cent discount up', () => {
    // 0.05 with 50% discount -> 2.5 cents -> 3 cents discount, net 2 cents
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });
});

describe('calculateInvoice: exact decimal arithmetic (R2, R11)', () => {
  it('4.35 x 100 is exactly 43500 cents (no float drift)', () => {
    const inv = calculateInvoice([{ unitPrice: 4.35, quantity: 100 }]);
    expect(inv.subtotalCents).toBe(43500);
  });

  it('8.25% tax on 10.01 is 82.5825 cents -> 83 cents', () => {
    const inv = calculateInvoice([{ unitPrice: 10.01, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.subtotalCents).toBe(1001);
    expect(inv.taxCents).toBe(83);
    expect(inv.totalCents).toBe(1084);
  });
});

describe('calculateInvoice: invalid input throws RangeError (R6, R7, R8)', () => {
  const valid = { unitPrice: 10, quantity: 1, taxRatePercent: 5 };

  it('items that is not an array throws RangeError', () => {
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
    expect(() => calculateInvoice({} as any)).toThrow(RangeError);
    expect(() => calculateInvoice('abc' as any)).toThrow(RangeError);
  });

  it('a null item throws RangeError', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });

  it('a negative unitPrice throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, unitPrice: -1 }])).toThrow(RangeError);
  });

  it('a NaN unitPrice throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, unitPrice: NaN }])).toThrow(RangeError);
  });

  it('an Infinity unitPrice throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, unitPrice: Infinity }])).toThrow(RangeError);
  });

  it('a string unitPrice throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, unitPrice: '10' as any }])).toThrow(RangeError);
  });

  it('a unitPrice with more than 2 decimal places throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, unitPrice: 1.005 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...valid, unitPrice: 0.001 }])).toThrow(RangeError);
  });

  it('a negative quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, quantity: -1 }])).toThrow(RangeError);
  });

  it('a NaN quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, quantity: NaN }])).toThrow(RangeError);
  });

  it('a missing quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 10 } as any])).toThrow(RangeError);
  });

  it('a negative taxRatePercent throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('a NaN taxRatePercent throws RangeError', () => {
    expect(() => calculateInvoice([{ ...valid, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  it('a negative discountPercent throws RangeError', () => {
    expect(() => calculateInvoice([valid], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('a discountPercent above 100 throws RangeError', () => {
    expect(() => calculateInvoice([valid], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([valid], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('a NaN or Infinity discountPercent throws RangeError', () => {
    expect(() => calculateInvoice([valid], { discountPercent: NaN })).toThrow(RangeError);
    expect(() => calculateInvoice([valid], { discountPercent: Infinity })).toThrow(RangeError);
  });

  it('a null options argument throws RangeError (not a TypeError)', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1 }], null as any)).toThrow(RangeError);
  });

  it('a null taxRatePercent is invalid input (not silently treated as the default 0)', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: null as any }])).toThrow(RangeError);
  });

  it('an invalid item later in the list still throws (no partial result)', () => {
    expect(() => calculateInvoice([valid, { ...valid, unitPrice: -2 }])).toThrow(RangeError);
  });
});
