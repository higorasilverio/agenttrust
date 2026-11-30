import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md -> test names in this file or acceptance.test.ts):
// R1 calculateInvoice(items, options) is the single entry point      -> "R1: returns an empty invoice for no items"
// R2 Prices in dollars, exact whole cents                            -> "R2: prices with cents are exact (no float drift)"
// R3 Discount applied to each line before tax                        -> acceptance: "applies the discount before tax";
//                                                                       "R3: discount is taken per line before that line's tax"
// R4 Each line has its own tax rate                                  -> "R4: each line uses its own tax rate"
// R5 Half-up rounding to the cent on each line, then lines summed    -> "R5: rounds half up per line, not on the total"
// R6 Invalid input throws RangeError                                 -> "R6: ..." tests below
// Defaults (discount 0, tax 0)                                       -> "R7: defaults discount and tax to 0"

describe('calculateInvoice', () => {
  test('R1: returns an empty invoice for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  test('R2: prices with cents are exact (no float drift)', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);

    // 19.99 * 3 = 59.97 exactly.
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('R3: discount is taken per line before that line\'s tax', () => {
    // Line 1: 10.00 gross, 50% off -> 5.00 discount, 5.00 taxable, 10% tax -> 0.50.
    // Line 2: 3.00 gross, 50% off -> 1.50 discount, 1.50 taxable, 10% tax -> 0.15.
    const invoice = calculateInvoice(
      [
        { unitPrice: 5, quantity: 2, taxRatePercent: 10 },
        { unitPrice: 3, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 50 },
    );
    // Gross: 1000 + 300 = 1300. Discounts: 500 + 150 = 650. Taxable: 500 + 150 = 650.
    // Tax: 50 + 15 = 65. Total: 1300 - 650 + 65 = 715.
    expect(invoice).toEqual({ subtotalCents: 1300, discountCents: 650, taxCents: 65, totalCents: 715 });
  });

  test('R4: each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 }, // tax 1000
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 }, // tax 500
      { unitPrice: 100, quantity: 1 }, // no rate -> 0
    ]);
    expect(invoice).toEqual({ subtotalCents: 30000, discountCents: 0, taxCents: 1500, totalCents: 31500 });
  });

  test('R4: supports fractional tax rates with two decimals', () => {
    // 10.00 at 8.25% -> 82.5 cents -> rounds half up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 83, totalCents: 1083 });
  });

  test('R5: rounds half up per line, not on the total', () => {
    // One line: 0.05 at 10% -> 0.5 cents -> 1 cent.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);

    // Two such lines: 1 + 1 = 2 cents (not 1 cent, which rounding the 1.0-cent total would give).
    const twoLines = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(twoLines.taxCents).toBe(2);
    expect(twoLines.totalCents).toBe(12);
  });

  test('R5: half-up rounding applies to discounts too', () => {
    // 0.01 with 50% off -> 0.5 cents discount -> 1 cent; taxable becomes 0.
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 1,
      discountCents: 1,
      taxCents: 0,
      totalCents: 0,
    });
  });

  test('R5: fractional discount percentages are exact then rounded half up', () => {
    // 10.00 * 33.33% = 333.3 cents -> 333.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 33.33 });
    expect(invoice.discountCents).toBe(333);
    expect(invoice.totalCents).toBe(667);
  });

  test('R5: total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 12.34, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 3, taxRatePercent: 6 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  test('R7: defaults discount and tax to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 4.5, quantity: 2 }]);
    expect(invoice).toEqual({ subtotalCents: 900, discountCents: 0, taxCents: 0, totalCents: 900 });
  });

  test('R7: a 100% discount zeroes the line, and its tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 5000, discountCents: 5000, taxCents: 0, totalCents: 0 });
  });

  describe('R6: invalid input throws RangeError', () => {
    const bad: Array<[string, () => unknown]> = [
      ['items is not an array', () => calculateInvoice(null as unknown as never[])],
      ['negative unitPrice', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unitPrice', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unitPrice', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unitPrice with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['tax rate with 3 decimals', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.255 }])],
      ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
      ['discount with 3 decimals', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 10.001 })],
    ];

    for (const [name, call] of bad) {
      test(name, () => {
        expect(call).toThrow(RangeError);
      });
    }
  });
});
