import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: basics', () => {
  it('returns an all-zero invoice for an empty item list', () => {
    expect(calculateInvoice([], {})).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal in whole cents for a simple line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }]).subtotalCents).toBe(2000);
  });

  it('is exact for decimal prices (no binary float drift)', () => {
    // 0.1 * 3 is 0.30000000000000004 in JS floats; the invoice must be 30 cents.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    // 19.99 * 3 = 59.97 dollars
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('treats a quantity of 0 as a zero line', () => {
    expect(calculateInvoice([{ unitPrice: 10.5, quantity: 0 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('defaults discountPercent to 0 when options are omitted', () => {
    const withoutOptions = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }]);
    const withEmptyOptions = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {});
    expect(withoutOptions.discountCents).toBe(0);
    expect(withEmptyOptions).toEqual(withoutOptions);
  });
});

describe('calculateInvoice: discount and tax order', () => {
  it('applies the discount before tax', () => {
    // 100.00 with 10% off -> 90.00 taxable; 10% tax on 90.00 -> 9.00
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('total equals subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 33.33, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 4.1, quantity: 7, taxRatePercent: 2 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('a 100% discount leaves zero tax and zero total', () => {
    const r = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 100 },
    );
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('accepts a fractional discount percent', () => {
    // 8.25% of 10.00 = 0.825 -> 83 cents (half up)
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents,
    ).toBe(83);
  });
});

describe('calculateInvoice: per-line tax', () => {
  it('uses each line\'s own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    // 5% of 10.00 = 50 cents, 10% of 10.00 = 100 cents
    expect(r.taxCents).toBe(150);
  });

  it('defaults a line tax rate to 0', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('calculateInvoice: rounding', () => {
  it('rounds a tax exactly half up (1 cent at 50% -> 1 cent)', () => {
    expect(
      calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents,
    ).toBe(1);
  });

  it('rounds a discount exactly half up (5 cents at 50% -> 3 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds tax per line, then sums (not sum then round)', () => {
    // Each line: 0.01 at 50% -> 0.5 cent -> 1 cent each; total tax 2 cents.
    // Summing first would give 0.02 at 50% -> 1 cent, which is wrong.
    const r = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  it('rounds discount per line, then sums (not sum then round)', () => {
    // Each line: 5 cents at 50% -> 2.5 -> 3 cents each; total discount 6.
    // Summing first would give 10 cents at 50% -> 5.
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });

  it('rounds a fractional-cent tax half up (82.5 cents -> 83)', () => {
    // 10.00 at 8.25% = 0.825 dollars = 82.5 cents
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents,
    ).toBe(83);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('rejects items that is not an array', () => {
    expect(() => calculateInvoice(null as unknown as never[], {})).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 10.005, quantity: 1 }])).toThrow(RangeError);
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
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('rejects a negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(
      RangeError,
    );
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(
      RangeError,
    );
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(
      RangeError,
    );
  });

  it('rejects a null item with RangeError (not a TypeError)', () => {
    expect(() =>
      calculateInvoice([null as unknown as { unitPrice: number; quantity: number }]),
    ).toThrow(RangeError);
  });

  it('rejects an invalid item even when it is not the first one', () => {
    expect(() =>
      calculateInvoice([
        { unitPrice: 1, quantity: 1 },
        { unitPrice: -2, quantity: 1 },
      ]),
    ).toThrow(RangeError);
  });
});

describe('calculateInvoice: limits', () => {
  it('does not silently lose precision when an amount exceeds Number.MAX_SAFE_INTEGER cents', () => {
    // 90071992547409.93 dollars = 9007199254740993 cents, which is not a safe integer.
    // The result cannot be exact as a JS number, so it should throw instead of rounding.
    expect(() =>
      calculateInvoice([{ unitPrice: 90071992547409.93, quantity: 1 }]),
    ).toThrow(RangeError);
  });
});
