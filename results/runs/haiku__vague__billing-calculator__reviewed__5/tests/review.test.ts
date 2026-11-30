import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements derived from SPEC.md (and what it implies):
// R1  calculateInvoice(items, options) is exported and returns whole cents.
// R2  Prices are dollars; result is exact (no float drift).
// R3  Discount applies to each line before tax.
// R4  Each line has its own tax rate (default 0).
// R5  Each line rounds half up to the cent; lines are then summed.
// R6  Invalid input throws RangeError.
// R7  Implied: discount is 0..100 (default 0); quantity is a non-negative integer;
//     unitPrice is non-negative with at most 2 decimals; tax rate is non-negative.
// R8  Implied: subtotal = sum of gross line amounts; total = subtotal - discount + tax.
// R9  Implied: empty item list yields zeros.

describe('calculateInvoice: basic results', () => {
  it('R1: returns the four cent fields as numbers', () => {
    const result = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(result).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
    for (const v of Object.values(result)) {
      expect(typeof v).toBe('number');
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('R8: subtotal is unit price times quantity with no discount or tax', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 3 }]);
    expect(result).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000 });
  });

  it('R9: empty item list yields all zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('R7: discount defaults to 0 when options are omitted', () => {
    const result = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }]);
    expect(result.discountCents).toBe(0);
  });

  it('R7: tax rate defaults to 0 when omitted', () => {
    const result = calculateInvoice([{ unitPrice: 100, quantity: 1 }]);
    expect(result.taxCents).toBe(0);
  });
});

describe('calculateInvoice: exactness (R2)', () => {
  it('19.99 x 3 is exactly 5997 cents, not a float-drifted value', () => {
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(result.subtotalCents).toBe(5997);
  });

  it('1.15 is exactly 115 cents', () => {
    const result = calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]);
    expect(result.subtotalCents).toBe(115);
  });

  it('a zero unit price is valid and yields zero', () => {
    const result = calculateInvoice([{ unitPrice: 0, quantity: 5, taxRatePercent: 10 }]);
    expect(result).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('calculateInvoice: discount and tax order (R3)', () => {
  it('applies the discount before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; 10% tax on 90.00 -> 9.00
    const result = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(result.discountCents).toBe(1000);
    expect(result.taxCents).toBe(900);
    expect(result.totalCents).toBe(9900);
  });

  it('a 100% discount leaves no tax', () => {
    const result = calculateInvoice(
      [{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }],
      { discountPercent: 100 },
    );
    expect(result).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });

  it('accepts fractional discount percentages exactly', () => {
    // 12.5% of 10.00 is 1.25 exactly
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 });
    expect(result.discountCents).toBe(125);
  });
});

describe('calculateInvoice: per-line tax rates (R4)', () => {
  it('each line uses its own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(1000);
  });

  it('accepts fractional tax rates such as 8.25%', () => {
    // 8.25% of 10.00 = 0.825 -> 83 cents
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(result.taxCents).toBe(83);
  });
});

describe('calculateInvoice: rounding half up per line (R5)', () => {
  it('rounds a half-cent tax up', () => {
    // 0.05 with 50% tax = 0.025 -> 0.03 (2.5 cents rounds up to 3)
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(3);
  });

  it('rounds a half-cent discount up', () => {
    // 0.05 with 50% discount = 0.025 -> discount 3 cents
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
  });

  it('rounds each line before summing (not the total once)', () => {
    // Each line tax is 2.5 cents -> rounds to 3 each -> 6 total.
    // Summing first (0.10 * 50% = 5 cents) would give 5, which is wrong.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
  });

  it('rounds half up on a non-integer tax result', () => {
    // 10.00 with 8.25% -> tax 82.5 cents -> 83
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(result.taxCents).toBe(83);
  });

  it('rounds half up for a discount of 0.5% on 9.99', () => {
    // 999 cents * 0.5% = 4.995 -> 5 cents
    const result = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }], { discountPercent: 0.5 });
    expect(result.discountCents).toBe(5);
  });

  it('total equals subtotal minus discount plus tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
      ],
      { discountPercent: 7 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });
});

describe('calculateInvoice: invalid input throws RangeError (R6, R7)', () => {
  it('rejects a discount below 0', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('rejects a non-finite discount', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects a fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects an Infinity unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    // Spec: prices have at most 2 decimals; a silent round would break exactness.
    expect(() => calculateInvoice([{ unitPrice: 0.125, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('rejects a non-array items argument', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
  });

  it('rejects a null line item with RangeError (not TypeError)', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(
      RangeError,
    );
  });

  it('rejects null options with RangeError (not TypeError)', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], null as unknown as { discountPercent?: number }),
    ).toThrow(RangeError);
  });
});
