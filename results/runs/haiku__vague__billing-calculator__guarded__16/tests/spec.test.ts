import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement coverage map (SPEC.md -> test names in this file):
// R1 exported calculateInvoice(items, options)            -> "options are optional and default to no discount"
// R2 exact whole-cent results from dollar prices          -> "sums prices exactly, avoiding float drift"
// R3 discount applied to each line before tax             -> "discount reduces the taxable base before tax"
// R4 each line has its own tax rate                       -> "each line uses its own tax rate"
// R5 half-up rounding per line, then lines are summed     -> "rounds tax half up per line before summing" and related
// R6 invalid input throws RangeError                      -> "throws RangeError for invalid input" and related
// R7 prices have at most 2 decimal places                 -> "rejects prices with more than 2 decimal places"
// R8 discount is 0 to 100                                 -> "rejects discounts outside 0 to 100"

describe('R1 signature and defaults', () => {
  test('options are optional and default to no discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(invoice).toEqual({ subtotalCents: 100, discountCents: 0, taxCents: 0, totalCents: 100 });
  });

  test('tax rate defaults to 0 when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 3, quantity: 2 }], {});
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(600);
  });

  test('empty item list produces a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R2 exact whole-cent results', () => {
  test('sums prices exactly, avoiding float drift', () => {
    // 0.1 * 3 in floating point is 0.30000000000000004
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('handles the classic 0.1 + 0.2 case in cents', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
  });

  test('all returned values are integers', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('R3 discount applied before tax', () => {
  test('discount reduces the taxable base before tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('tax is not charged on the discounted-away amount', () => {
    // Tax on the full 100.00 would be 10.00; on the 90.00 net it is 9.00.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice.taxCents).toBe(900);
  });
});

describe('R4 per-line tax rates', () => {
  test('each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // tax 1.00
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 }, // tax 0
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // tax 2.00
    ]);
    expect(invoice.taxCents).toBe(300);
    expect(invoice.totalCents).toBe(3000 + 300);
  });

  test('fractional tax rates such as 8.25% are exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });
});

describe('R5 half-up rounding per line, then summed', () => {
  test('rounds tax half up per line before summing', () => {
    // Each line: 0.05 * 10% = 0.005 dollars = 0.5 cents -> rounds up to 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('a single half-cent tax rounds up', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('a tax amount just under half a cent rounds down', () => {
    // 0.04 * 10% = 0.4 cents -> 0
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('a discount of exactly half a cent rounds up', () => {
    // 0.01 * 50% = 0.5 cents -> 1 cent discount
    const invoice = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(0);
  });

  test('line discount rounds half up before tax is computed on the net', () => {
    // 0.99 with 50% discount: discount 49.5 cents -> 50; net 49 cents; tax 0.
    const invoice = calculateInvoice([{ unitPrice: 0.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(invoice.subtotalCents).toBe(99);
    expect(invoice.discountCents).toBe(50);
    // net = 49, tax = 4.9 -> 5
    expect(invoice.taxCents).toBe(5);
    expect(invoice.totalCents).toBe(49 + 5);
  });

  test('totals equal subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 2.37, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.99, quantity: 5, taxRatePercent: 13 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('R6 invalid input throws RangeError', () => {
  test('throws RangeError for invalid input', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }])).toThrow(RangeError);
  });

  test('throws RangeError when items is not an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });
});

describe('R7 prices have at most 2 decimal places', () => {
  test('rejects prices with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 0.001, quantity: 1 }])).toThrow(RangeError);
  });

  test('accepts prices with exactly 2 decimal places', () => {
    expect(calculateInvoice([{ unitPrice: 1.99, quantity: 1 }]).subtotalCents).toBe(199);
  });
});

describe('R8 discount range', () => {
  test('rejects discounts outside 0 to 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: Number.NaN })).toThrow(RangeError);
  });

  test('accepts the boundaries 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});
