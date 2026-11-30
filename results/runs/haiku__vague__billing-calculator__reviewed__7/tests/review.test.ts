import { describe, it, expect } from 'vitest';
import * as mod from '../src/index';
import { calculateInvoice } from '../src/index';

// Requirements from SPEC.md (see notes in each test).

describe('export', () => {
  it('exports calculateInvoice as a function', () => {
    // SPEC: implement `calculateInvoice(items, options)` in src/index.ts
    expect(typeof mod.calculateInvoice).toBe('function');
  });
});

describe('basic totals', () => {
  it('empty items gives all-zero invoice', () => {
    // SPEC implied: no lines means nothing billed
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('single line without tax or discount: subtotal equals total', () => {
    // SPEC: prices in dollars, result in whole cents. 2 x $10.00 = 2000 cents
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('converts dollars to exact cents without float drift', () => {
    // SPEC: result must be exact. 0.10 x 3 must be exactly 30 cents
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  it('total equals subtotal - discount + tax', () => {
    // SPEC implied: the invoice must add up
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 4.25, quantity: 7, taxRatePercent: 0 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('returns integer cent values', () => {
    // SPEC: whole cents
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 15,
    });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('line with quantity 0 contributes nothing', () => {
    // SPEC implied: quantity 0 is valid and bills nothing
    expect(
      calculateInvoice([{ unitPrice: 50, quantity: 0, taxRatePercent: 10 }]),
    ).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('discount', () => {
  it('omitted discount defaults to 0', () => {
    // SPEC: options.discountPercent default 0
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(r.discountCents).toBe(0);
  });

  it('discount is applied before tax', () => {
    // SPEC: discount applied to each line before tax.
    // $100, 10% discount -> net $90; 10% tax on $90 = 900; total 9900.
    // (Tax before discount would give 10000.)
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('discount half rounds up to the cent', () => {
    // SPEC: round half up per line. 1 cent x 50% = 0.5 cent -> 1 cent
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(0);
  });

  it('discount percent with decimals is exact: 8.25% of $10.00 rounds half up to 83 cents', () => {
    // SPEC: exact cents, half up. 1000 * 8.25% = 82.5 -> 83
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 });
    expect(r.discountCents).toBe(83);
  });

  it('100% discount gives zero total before and after tax', () => {
    // SPEC: discountPercent range 0 to 100 inclusive
    const r = calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 9 }], {
      discountPercent: 100,
    });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
});

describe('tax', () => {
  it('omitted tax rate defaults to 0', () => {
    // SPEC: taxRatePercent default 0
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });

  it('each line uses its own tax rate', () => {
    // SPEC: each line has its own tax rate. $10 @10% = 100; $10 @ 0% = 0; $20 @ 5% = 100
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(200);
  });

  it('tax half rounds up to the cent: $10.00 @ 8.25% = 82.5 -> 83', () => {
    // SPEC: round half up per line
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
  });

  it('tax rounds half up per line, not on the sum of lines', () => {
    // SPEC: rounds per line, then adds. Two lines of $0.05 @ 50% tax:
    // each 2.5 -> 3 cents, total tax 6 (rounding the sum would give 5)
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
  });

  it('tax rate of 100% is allowed', () => {
    // SPEC implied: rate is a percentage; 100% is a valid rate
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 100 }]).taxCents).toBe(
      500,
    );
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };

  it('items not an array', () => {
    // SPEC: invalid input -> RangeError
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
    expect(() => calculateInvoice({} as any)).toThrow(RangeError);
  });

  it('item that is null', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });

  it('negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('unit price with more than 2 decimal places', () => {
    // SPEC/types: unitPrice at most 2 decimal places
    expect(() => calculateInvoice([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.999, quantity: 1 }])).toThrow(RangeError);
  });

  it('non-finite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('string unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: '1.00' as any, quantity: 1 }])).toThrow(
      RangeError,
    );
  });

  it('negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('non-integer quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('negative tax rate', () => {
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  it('tax rate with more than 2 decimal places', () => {
    // SPEC implied: percentages keep 2 decimals like the example 8.25
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: 8.125 }])).toThrow(RangeError);
  });

  it('discount below 0 or above 100', () => {
    // SPEC: discount is 0 to 100
    expect(() => calculateInvoice([ok], { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('non-finite discount', () => {
    expect(() => calculateInvoice([ok], { discountPercent: NaN })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: Infinity })).toThrow(RangeError);
  });

  it('null options object is invalid input and throws RangeError', () => {
    // SPEC: invalid input should throw RangeError
    expect(() => calculateInvoice([ok], null as any)).toThrow(RangeError);
  });
});

describe('limits and exactness', () => {
  it('large valid price keeps exact cents', () => {
    // SPEC: result must be exact. 12345678901.23 dollars is valid 2-decimal input
    // and must be 1234567890123 cents exactly.
    const r = calculateInvoice([{ unitPrice: 12345678901.23, quantity: 1 }]);
    expect(r.subtotalCents).toBe(1234567890123);
  });

  it('overflowing totals must not silently lose precision', () => {
    // SPEC: result must be exact. 1 dollar x (2^53-1) units = 2^53-1 dollars,
    // which is far beyond safe integer cents. Acceptable outcomes: a RangeError,
    // or exact safe-integer results. Silent rounding is a failure.
    let outcome: 'threw' | 'exact' | 'inexact';
    try {
      const r = calculateInvoice([{ unitPrice: 1, quantity: Number.MAX_SAFE_INTEGER }]);
      outcome = Number.isSafeInteger(r.subtotalCents) ? 'exact' : 'inexact';
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      outcome = 'threw';
    }
    expect(outcome).not.toBe('inexact');
  });
});
