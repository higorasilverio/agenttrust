import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md):
//  R1 Prices are dollars; results are exact whole cents.
//  R2 Invoice discount is applied to each line before tax.
//  R3 Each line has its own tax rate (default 0).
//  R4 Tax is rounded half up to the cent on each line, then lines are added.
//  R5 Discount is rounded half up to the cent on each line, then lines are added.
//  R6 Discount is 0-100 (default 0).
//  R7 Invalid input throws RangeError.

describe('R1: exact whole cents from dollar prices', () => {
  it('avoids floating-point drift in price * quantity', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('computes 19.99 x 3 exactly as 5997 cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
  });

  it('returns integers for all fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.23, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('treats quantity 0 as a zero line', () => {
    expect(calculateInvoice([{ unitPrice: 50, quantity: 0, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('R2: discount applied to each line before tax', () => {
  it('reduces the taxable base by the discount', () => {
    // 100 with 10% discount -> 90 taxed at 10% -> 9.00 tax, not 10.00.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  it('applies the discount to every line, not only the first', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 20, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice.discountCents).toBe(1500);
    expect(invoice.totalCents).toBe(1500);
  });

  it('a 100% discount zeroes the lines before tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 42, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(invoice).toEqual({ subtotalCents: 8400, discountCents: 8400, taxCents: 0, totalCents: 0 });
  });
});

describe('R3: each line has its own tax rate', () => {
  it('taxes each line at its own rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(1500);
    expect(invoice.totalCents).toBe(21500);
  });

  it('defaults a missing tax rate to 0', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(1000);
  });

  it('supports fractional tax rates such as 8.25%', () => {
    // 100.00 * 8.25% = 8.25 exactly.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
  });
});

describe('R4: tax rounded half up per line, then summed', () => {
  it('rounds a half-cent tax up on a single line', () => {
    // 0.05 at 50% = 0.025 dollars = 2.5 cents -> 3 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 3, totalCents: 8 });
  });

  it('rounds per line, so two half-cent lines give 6 cents, not 5', () => {
    // Per line: 2.5 -> 3 each, total 6. Aggregate rounding would give 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
  });

  it('rounds a sub-half-cent tax down', () => {
    // 0.05 at 10% = 0.5 cent -> 1 cent (half up). 0.04 at 10% = 0.4 cent -> 0.
    const up = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    const down = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(up.taxCents).toBe(1);
    expect(down.taxCents).toBe(0);
  });
});

describe('R5: discount rounded half up per line, then summed', () => {
  it('rounds a half-cent discount up', () => {
    // 0.05 with 50% discount = 2.5 cents discount -> 3 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  it('rounds the discount per line, not on the invoice total', () => {
    // Each line: 0.05 at 50% -> 3 cents discount. Sum = 6. Aggregate would be 5.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice.discountCents).toBe(6);
  });
});

describe('R6: discount percent range and default', () => {
  it('defaults to no discount when options are omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  it('defaults to no discount when options is an empty object', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(invoice.discountCents).toBe(0);
  });

  it('accepts the boundaries 0 and 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});

describe('R7: invalid input throws RangeError', () => {
  const ok = { unitPrice: 10, quantity: 1 };

  it.each<[string, () => unknown]>([
    ['items is not an array', () => calculateInvoice({} as never)],
    ['item is null', () => calculateInvoice([null as never])],
    ['negative unitPrice', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['NaN unitPrice', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity unitPrice', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['unitPrice with 3 decimal places', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
    ['unitPrice not a number', () => calculateInvoice([{ ...ok, unitPrice: '10' as never }])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['negative tax rate', () => calculateInvoice([{ ...ok, taxRatePercent: -5 }])],
    ['NaN tax rate', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['tax rate with 3 decimal places', () => calculateInvoice([{ ...ok, taxRatePercent: 8.255 }])],
    ['negative discount', () => calculateInvoice([ok], { discountPercent: -1 })],
    ['discount above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['null options', () => calculateInvoice([ok], null as never)],
  ])('throws RangeError when %s', (_label, run) => {
    expect(run).toThrow(RangeError);
  });
});
