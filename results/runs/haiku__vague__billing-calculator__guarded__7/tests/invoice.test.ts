import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// SPEC requirement IDs:
//  R1 - calculateInvoice(items, options) is exported from src/index.ts
//  R2 - prices are dollars; result is exact whole cents
//  R3 - invoice discount applied to each line before tax
//  R4 - each line has its own tax rate
//  R5 - each line rounds half up to the cent, then lines are added
//  R6 - invalid input throws RangeError

describe('R1: API', () => {
  test('R1: calculateInvoice is a function that accepts items and optional options', () => {
    expect(typeof calculateInvoice).toBe('function');
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }])).toEqual({
      subtotalCents: 100,
      discountCents: 0,
      taxCents: 0,
      totalCents: 100,
    });
  });

  test('R1: options defaults to no discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 5 }], {});
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 50, totalCents: 1050 });
  });

  test('R1: an empty item list gives a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R2: exact whole cents', () => {
  test('R2: classic float case 0.1 * 3 is exactly 30 cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  test('R2: 0.1 + 0.2 style sums are exact', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('R2: large amounts stay exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 1234567.89, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(370370367);
  });

  test('R2: prices with 2 decimals such as 9.99 are exact', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 7 }]).subtotalCents).toBe(6993);
  });

  test('R2: all returned fields are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 3.33, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 7.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('R3: discount applied before tax', () => {
  test('R3: discount reduces the taxable base', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('R3: discount applies to each line on its own', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 50, quantity: 1 },
        { unitPrice: 50, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 20 },
    );
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 400, totalCents: 8400 });
  });

  test('R3: 100% discount makes every line zero', () => {
    const invoice = calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 9 }], {
      discountPercent: 100,
    });
    expect(invoice).toEqual({ subtotalCents: 2468, discountCents: 2468, taxCents: 0, totalCents: 0 });
  });

  test('R3: 0% discount changes nothing', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 0 });
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 100, totalCents: 1100 });
  });
});

describe('R4: per-line tax rate', () => {
  test('R4: each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 30000, discountCents: 0, taxCents: 1500, totalCents: 31500 });
  });

  test('R4: fractional tax rate such as 8.25% is applied exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
  });
});

describe('R5: per-line half-up rounding, then sum', () => {
  test('R5: a half cent on a line rounds up', () => {
    // 0.05 dollars at 10% tax = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('R5: a half cent on a discount rounds up', () => {
    // 5 cents at 10% discount = 0.5 cent discount -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });

  test('R5: rounding happens per line, so two half-cent lines give two cents', () => {
    // Each line: 0.5 cent tax -> 1 cent. Summed per line = 2 (not 1 from the combined 1 cent).
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('R5: rounding on discount and then tax is done per line', () => {
    // 0.15 dollars = 15 cents. Discount 10% = 1.5 -> 2 cents, net 13.
    // Tax 10% of 13 = 1.3 -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 15, discountCents: 2, taxCents: 1, totalCents: 14 });
  });

  test('R5: a tax of exactly x.5 cents is rounded up, not to even', () => {
    // 2.5 cents tax -> 3 (half up); banker's rounding would give 2.
    // 25 cents at 10% = 2.5 cents
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(3);
  });
});

describe('R6: invalid input throws RangeError', () => {
  test('R6: non-array items throws RangeError', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });

  test('R6: negative unit price throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('R6: NaN or Infinity unit price throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }])).toThrow(RangeError);
  });

  test('R6: unit price with more than 2 decimal places throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('R6: negative quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  test('R6: fractional quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('R6: NaN quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: Number.NaN }])).toThrow(RangeError);
  });

  test('R6: negative tax rate throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  test('R6: tax rate above 100 throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  test('R6: discount above 100 throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(
      RangeError,
    );
  });

  test('R6: negative discount throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 })).toThrow(RangeError);
  });

  test('R6: NaN discount throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: Number.NaN })).toThrow(
      RangeError,
    );
  });
});
