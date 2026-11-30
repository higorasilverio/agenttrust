import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements from SPEC.md (explicit and implied):
// R1  calculateInvoice(items, options) is exported from src/index.ts.
// R2  Prices are dollars; results are whole cents (exact, no float drift).
// R3  Invoice discount applies to each line before tax.
// R4  Each line has its own tax rate; default 0.
// R5  Rounding is half up to the cent, applied per line (discount and tax), then lines are summed.
// R6  Invalid input throws RangeError.
// Implied: discountPercent in [0, 100], default 0; quantity a non-negative integer;
// unitPrice at most 2 decimal places and >= 0; taxRatePercent >= 0 and finite;
// items must be an array; each item must be an object; totals are consistent
// (total = subtotal - discount + tax); result must be exact even for large amounts.

describe('calculateInvoice: basic behaviour', () => {
  it('R1: is a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('R2: returns whole-cent integers for dollar prices', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  it('R2: 19.99 * 3 is exactly 5997 cents', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });

  it('R4: tax defaults to 0 when taxRatePercent is omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(1000);
  });

  it('discount defaults to 0 when options are omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
  });

  it('empty items list returns zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('quantity 0 contributes nothing', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('totalCents = subtotalCents - discountCents + taxCents', () => {
    const r = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }, { unitPrice: 3.33, quantity: 7, taxRatePercent: 5 }],
      { discountPercent: 15 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('calculateInvoice: discount (R3)', () => {
  it('discount is applied before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; 10% tax on 90.00 -> 9.00; total 99.00
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('tax is NOT computed on the undiscounted amount', () => {
    // If tax were on 100.00 it would be 1000, not 900.
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.taxCents).not.toBe(1000);
  });

  it('100% discount makes the line free including tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 42.5, quantity: 2, taxRatePercent: 20 }],
      { discountPercent: 100 },
    );
    expect(r.discountCents).toBe(8500);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });

  it('0% discount changes nothing', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 0 });
    expect(r.discountCents).toBe(0);
    expect(r.taxCents).toBe(100);
  });

  it('discount with fractional percent is exact and half-up (12.5% of 1.00 = 12.5c -> 13c)', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(13);
  });
});

describe('calculateInvoice: per-line tax rates (R4)', () => {
  it('each line uses its own tax rate', () => {
    // line A: 10.00 @ 10% = 1.00; line B: 10.00 @ 0% = 0
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
  });

  it('two lines with different rates are not averaged or shared', () => {
    // 10.00 @ 20% = 200; 10.00 @ 5% = 50; total tax 250
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(250);
  });

  it('fractional tax rate 8.25% on 19.99 is 164.9175c -> 165c', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(165);
  });
});

describe('calculateInvoice: rounding (R5)', () => {
  it('tax rounds half up: 5c @ 50% = 2.5c -> 3c', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(3);
  });

  it('discount rounds half up: 5c @ 50% = 2.5c -> 3c', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
  });

  it('tax is rounded per line, not once on the invoice total', () => {
    // Per line: 2.5c -> 3c each, sum 6c. On the invoice total: 5c @ 50% = 2.5c -> 3c.
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
  });

  it('discount is rounded per line, not once on the invoice total', () => {
    // Per line: 2.5c -> 3c each, sum 6c. Invoice-level: 5c @ 50% -> 3c.
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });

  it('tax on a discounted line rounds half up: 1.00 @ 50% off, 8.25% tax -> 4.125c -> 4c', () => {
    const r = calculateInvoice(
      [{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(50);
    expect(r.taxCents).toBe(4);
  });

  it('half-up on tax of exactly .5 cents rounds up, not to even', () => {
    // 0.15 @ 50% = 7.5c -> 8c (banker's rounding would give 8 too, so use 0.25 @ 50% = 12.5c -> 13c)
    const r = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(13);
  });

  it('a line with value below half a cent rounds down', () => {
    // 0.01 @ 10% = 0.1c -> 0c
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(0);
  });
});

describe('calculateInvoice: invalid input throws RangeError (R6)', () => {
  it('items not an array', () => {
    expect(() => calculateInvoice({} as never)).toThrow(RangeError);
  });

  it('item is null', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  it('negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('unitPrice with 3 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 10.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('unitPrice NaN', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('unitPrice Infinity', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('unitPrice as a string', () => {
    expect(() => calculateInvoice([{ unitPrice: '10' as never, quantity: 1 }])).toThrow(RangeError);
  });

  it('negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('quantity NaN', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('quantity beyond safe integer range', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 2 ** 60 }])).toThrow(RangeError);
  });

  it('negative taxRatePercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('taxRatePercent Infinity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
  });

  it('discountPercent negative', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('discountPercent above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('discountPercent NaN', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });
});

describe('calculateInvoice: exactness for large amounts (R2)', () => {
  it('large amount whose cents exceed 2^53 is either exact or rejected with RangeError', () => {
    // 1000000000000000.5 dollars = 100000000000000050 cents, not representable as a double.
    let result: ReturnType<typeof calculateInvoice> | undefined;
    try {
      result = calculateInvoice([{ unitPrice: 1000000000000000.5, quantity: 1 }]);
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      return;
    }
    expect(BigInt(result!.subtotalCents)).toBe(100000000000000050n);
  });
});
