import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

// Helper: cast invalid inputs without tripping the type checker.
const bad = (v: unknown) => v as never;

describe('basic totals', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('converts dollar price to whole cents exactly (19.99 x 3 = 5997 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
    expect(r.totalCents).toBe(5997);
  });

  it('defaults discount and tax to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000 });
  });

  it('accepts an empty options object as default 0 discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(r.discountCents).toBe(0);
  });

  it('accepts a zero unit price and zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('discount', () => {
  it('applies a percentage discount to the line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(100);
    expect(r.totalCents).toBe(900);
  });

  it('accepts the boundaries 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('rejects a discount below 0', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects an infinite discount', () => {
    expect(() => calculateInvoice([], { discountPercent: Infinity })).toThrow(RangeError);
  });

  it('rounds the line discount half up (0.05 at 10% = 0.5 cent -> 1 cent)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(4);
  });
});

describe('tax', () => {
  it('applies tax per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(1100);
  });

  it('supports fractional percentages (8.25%)', () => {
    // 10.00 * 8.25% = 82.5 cents -> rounds half up to 83
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });

  it('computes tax on the discounted amount, not the list price', () => {
    // 10.00 with 10% discount -> 9.00 net, tax 10% -> 0.90
    const r = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });

  it('rounds the line tax half up (0.05 at 10% = 0.5 cent -> 1 cent)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(1);
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  it('rejects a NaN tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });
});

describe('rounding is per line, then summed', () => {
  it('rounds tax on each line separately before adding', () => {
    // Each line: 0.05 * 10% = 0.5 cent -> 1 cent each; sum = 2 (not round(1.0) = 1)
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });

  it('rounds discount on each line separately before adding', () => {
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1 },
      { unitPrice: 0.05, quantity: 1 },
    ];
    expect(calculateInvoice(items, { discountPercent: 10 }).discountCents).toBe(2);
  });

  it('totals equal subtotal - discount + tax', () => {
    const items: LineItem[] = [
      { unitPrice: 3.33, quantity: 3, taxRatePercent: 7.5 },
      { unitPrice: 0.99, quantity: 7, taxRatePercent: 8.25 },
    ];
    const r = calculateInvoice(items, { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('invalid input throws RangeError', () => {
  it('rejects non-array items', () => {
    expect(() => calculateInvoice(bad({ unitPrice: 1, quantity: 1 }))).toThrow(RangeError);
  });

  it('rejects a null line item', () => {
    expect(() => calculateInvoice(bad([null]))).toThrow(RangeError);
  });

  it('rejects a non-object line item', () => {
    expect(() => calculateInvoice(bad([5]))).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN and Infinity unit prices', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a string unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: bad('10'), quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with 3 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with 9 decimal places instead of silently rounding it to 0', () => {
    // Spec: prices have at most 2 decimals. 0.000000001 must not become 0 cents.
    expect(() => calculateInvoice([{ unitPrice: 0.000000001, quantity: 1 }])).toThrow(RangeError);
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

  it('rejects a missing quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1 } as never])).toThrow(RangeError);
  });

  it('rejects a null options argument', () => {
    expect(() => calculateInvoice([], bad(null))).toThrow(RangeError);
  });
});

describe('exactness', () => {
  it('accepts a 2-decimal price that is large in magnitude without false rejection', () => {
    // 1000000000.01 has exactly 2 decimals and must be accepted.
    const r = calculateInvoice([{ unitPrice: 1000000000.01, quantity: 1 }]);
    expect(r.subtotalCents).toBe(100000000001);
  });

  it('does not silently return an inexact total above Number.MAX_SAFE_INTEGER', () => {
    // 0.02 * (2^53 - 1) = 18014398509481982 cents: not representable as a double.
    // The spec requires an exact result, so the only acceptable outcome is a RangeError.
    const huge = () => calculateInvoice([{ unitPrice: 0.02, quantity: Number.MAX_SAFE_INTEGER }]);
    let result: ReturnType<typeof calculateInvoice> | undefined;
    try {
      result = huge();
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      return;
    }
    expect(Number.isSafeInteger(result.subtotalCents)).toBe(true);
  });
});
