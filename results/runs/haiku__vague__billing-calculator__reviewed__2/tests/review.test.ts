import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Each test checks one requirement from SPEC.md (or something it clearly implies).
// Expected values are computed by hand from the spec, not from the implementation.

describe('basics', () => {
  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('returns subtotal in whole cents from dollars (2 x 10.00 = 2000 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(r.subtotalCents).toBe(2000);
    expect(r.totalCents).toBe(2000);
  });

  it('defaults discount and tax to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 0, totalCents: 1000 });
  });

  it('computes an exact total with no float drift (3 x 19.99 = 5997 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });
});

describe('discount', () => {
  it('applies the invoice discount percentage to the line', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1000);
    expect(r.totalCents).toBe(9000);
  });

  it('discount 100% gives a zero total', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(r.totalCents).toBe(0);
  });

  it('rounds the line discount half up to the cent (0.05 at 50% -> 3 cents)', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents (half up)
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('computes a non-integer discount exactly (33.33% of 100.00 = 3333 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 33.33 });
    expect(r.discountCents).toBe(3333);
  });

  it('rounds a fractional-cent discount half up (12.5% of 7 cents -> 1 cent)', () => {
    // 7 * 12.5% = 0.875 cents -> 1 cent
    const r = calculateInvoice([{ unitPrice: 0.07, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(6);
  });
});

describe('tax', () => {
  it('applies the discount before tax (100.00, 10% off, 10% tax -> tax 90.00)', () => {
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('rounds the line tax half up (0.05 at 10% -> 1 cent)', () => {
    // 5 cents * 10% = 0.5 cents -> 1 cent
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(1);
  });

  it('supports fractional tax rates (8.25% of 10.00 = 82.5 cents -> 83 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });

  it('rounds tax per line before summing lines (two 0.05 lines at 10% -> 2 cents, not 1)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.subtotalCents).toBe(10);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(12);
  });

  it('uses each line\'s own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(1000);
    expect(r.totalCents).toBe(16000);
  });
});

describe('invalid input throws RangeError', () => {
  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects a non-integer quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects a NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(
      RangeError,
    );
  });

  it('rejects a negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(
      RangeError,
    );
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('rejects items that are not an array', () => {
    expect(() => calculateInvoice({} as any)).toThrow(RangeError);
  });

  it('rejects a null line item with RangeError, not a TypeError', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });
});

describe('limits', () => {
  it('throws RangeError instead of returning an inexact total when cents exceed the safe integer range', () => {
    // 1e13 dollars * 1000 = 1e18 cents, beyond Number.MAX_SAFE_INTEGER
    expect(() => calculateInvoice([{ unitPrice: 1e13, quantity: 1000 }])).toThrow(RangeError);
  });
});
