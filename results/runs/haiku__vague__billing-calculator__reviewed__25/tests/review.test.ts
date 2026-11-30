import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements taken from SPEC.md and the type comments in src/index.ts:
// R1  calculateInvoice(items, options) exists and returns whole-cent values.
// R2  Prices are dollars with at most 2 decimal places; more than 2 is invalid.
// R3  Discount is applied to each line before tax.
// R4  Each line has its own tax rate; default 0.
// R5  Rounding is half up to the cent on each line, then lines are summed.
// R6  Invalid input throws RangeError.
// R7  discountPercent is 0..100, default 0.
// R8  quantity is a non-negative integer.
// R9  Empty items is a valid invoice of zero.
// R10 total = subtotal - discount + tax.

describe('basic totals', () => {
  it('R1: returns whole-cent subtotal for a simple line', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(3000);
  });

  it('R10: total equals subtotal minus discount plus tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  it('R9: empty items gives a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('R8: quantity 0 gives a zero line', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }]);
    expect(inv.totalCents).toBe(0);
  });

  it('R2: 0.1 dollars times 3 is exactly 30 cents (no float drift)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
  });
});

describe('defaults', () => {
  it('R4: default tax rate is 0', () => {
    const inv = calculateInvoice([{ unitPrice: 5, quantity: 2 }]);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(1000);
  });

  it('R7: default discount is 0 when options omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 5, quantity: 2 }]);
    expect(inv.discountCents).toBe(0);
  });
});

describe('discount and tax ordering', () => {
  it('R3: tax is computed on the discounted amount', () => {
    // 100.00 with 10% off -> net 90.00; 8.25% tax on 90.00 = 7.425 -> 7.43 (half up)
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(1000);
    expect(inv.taxCents).toBe(743);
    expect(inv.totalCents).toBe(9743);
  });
});

describe('rounding', () => {
  it('R5: discount of 2.5 cents rounds half up to 3', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
  });

  it('R5: tax of 2.5 cents rounds half up to 3', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(inv.taxCents).toBe(3);
  });

  it('R5: rounding happens per line, then lines are summed', () => {
    // Each line's tax is 2.5 cents -> 3 each -> 6 total.
    // Rounding the combined 10 cents would give 5, which is wrong per the spec.
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
  });

  it('R5: discount rounding happens per line, then lines are summed', () => {
    // Each line's discount is 2.5 cents -> 3 each -> 6 total (not 5).
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(6);
  });

  it('R5: 1.01 at 8.25% tax is 8.3325 cents -> 8 cents', () => {
    const inv = calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(8);
  });

  it('R5: 33.33% discount on 10.00 is 333.3 cents -> 333', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 33.33 });
    expect(inv.discountCents).toBe(333);
  });

  it('R5: tax rate with 3 decimals (8.125%) is applied exactly', () => {
    // 1000 cents * 8.125% = 81.25 -> 81
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.125 }]);
    expect(inv.taxCents).toBe(81);
  });
});

describe('boundary values', () => {
  it('R7: discountPercent 100 makes the invoice free (before tax)', () => {
    const inv = calculateInvoice([{ unitPrice: 12.34, quantity: 2 }], { discountPercent: 100 });
    expect(inv.discountCents).toBe(2468);
    expect(inv.totalCents).toBe(0);
  });

  it('R7: discountPercent 0 gives no discount', () => {
    const inv = calculateInvoice([{ unitPrice: 12.34, quantity: 2 }], { discountPercent: 0 });
    expect(inv.discountCents).toBe(0);
  });

  it('R2: a price with exactly 2 decimals is accepted', () => {
    const inv = calculateInvoice([{ unitPrice: 4.35, quantity: 1 }]);
    expect(inv.subtotalCents).toBe(435);
  });
});

describe('invalid input throws RangeError', () => {
  it('R2: unitPrice with 3 decimal places throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('R2: unitPrice that is negative throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('R2: unitPrice NaN throws', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('R2: unitPrice Infinity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('R2: unitPrice given as a string throws', () => {
    // @ts-expect-error testing runtime invalid input
    expect(() => calculateInvoice([{ unitPrice: '8.25', quantity: 1 }])).toThrow(RangeError);
  });

  it('R8: negative quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('R8: fractional quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('R8: NaN quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('R7: discountPercent above 100 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('R7: negative discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('R7: NaN discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('R4: negative tax rate throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('R4: NaN tax rate throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(
      RangeError,
    );
  });

  it('R6: items that is not an array throws', () => {
    // @ts-expect-error testing runtime invalid input
    expect(() => calculateInvoice(null, {})).toThrow(RangeError);
  });

  it('R6: a null line item throws RangeError, not a TypeError', () => {
    // @ts-expect-error testing runtime invalid input
    expect(() => calculateInvoice([null])).toThrow(RangeError);
  });

  it('R6: a line item missing unitPrice throws RangeError', () => {
    // @ts-expect-error testing runtime invalid input
    expect(() => calculateInvoice([{ quantity: 1 }])).toThrow(RangeError);
  });

  it('R6: a result beyond the safe integer range throws instead of returning an inexact value', () => {
    // 1e15 dollars = 1e17 cents, far above Number.MAX_SAFE_INTEGER
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1 }])).toThrow(RangeError);
  });
});
