import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Expected values are worked out by hand from SPEC.md, not taken from the code.

describe('calculateInvoice: basics', () => {
  it('exports calculateInvoice as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([], {})).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('converts dollars to exact cents with no tax or discount (19.99 x 3 = 5997)', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
    expect(r.totalCents).toBe(5997);
    expect(r.discountCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });

  it('is exact for values that are inexact in binary floating point (0.29 x 100 = 2900)', () => {
    const r = calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]);
    expect(r.subtotalCents).toBe(2900);
  });

  it('returns integer cent values', () => {
    const r = calculateInvoice([{ unitPrice: 1.23, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('total equals subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 10.0, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 3.33, quantity: 3, taxRatePercent: 7 },
      ],
      { discountPercent: 15 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('calculateInvoice: defaults', () => {
  it('treats omitted options as discountPercent 0', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(1000);
  });

  it('treats omitted taxRatePercent as 0', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 });
    expect(r.taxCents).toBe(0);
  });
});

describe('calculateInvoice: discount', () => {
  it('accepts 0% and 100% as boundaries (100% gives a zero total)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 });
    expect(r.discountCents).toBe(1000);
    expect(r.totalCents).toBe(0);
  });

  it('rounds the line discount half up (0.05 at 50% = 0.025 -> 3 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds the discount per line before summing (two lines of 0.05 at 50% -> 6, not 5)', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });

  it('applies a fractional percentage exactly (33.33% of 100.00 = 3333 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 33.33 });
    expect(r.discountCents).toBe(3333);
  });
});

describe('calculateInvoice: tax', () => {
  it('applies the line tax to the discounted amount, not the gross (10.00 at 10% off then 10% tax = 90)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });

  it('applies a two-decimal tax rate exactly (8.25% of 10.00 = 82.5 -> 83 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
  });

  it('rounds tax half up on the line (0.05 at 10% = 0.5 -> 1 cent)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(1);
    expect(r.totalCents).toBe(6);
  });

  it('rounds tax per line before summing (two lines of 0.05 at 10% -> 2, not 1)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  it('uses each line\'s own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(100 + 50);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('throws when items is not an array', () => {
    expect(() => calculateInvoice(null as unknown as never[], {})).toThrow(RangeError);
  });

  it('throws when a line item is null (not a TypeError)', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }], {})).toThrow(
      RangeError,
    );
  });

  it('throws for a negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for NaN and Infinity unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for a unitPrice with 3 decimal places (1.005)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for a unitPrice with more than 2 decimal places even when tiny (1.000000001)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.000000001, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for a fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('throws for a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('throws for discountPercent above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('throws for a negative discountPercent', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('throws for a negative taxRatePercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('throws for a taxRatePercent with more than 2 decimal places (8.255)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.255 }])).toThrow(RangeError);
  });

  it('throws for an absurdly large total instead of returning an unsafe number', () => {
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1 }])).toThrow(RangeError);
  });
});
