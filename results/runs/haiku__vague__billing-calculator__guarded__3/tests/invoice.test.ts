import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md):
// R1 calculateInvoice(items, options) exists and returns an Invoice.      -> "returns all four fields"
// R2 exact whole-cent results from dollar prices (no float drift).        -> "exact cents for 1.15 * 3"
// R3 discount applied to each line before tax.                            -> "discount reduces the taxable base"
// R4 each line has its own tax rate.                                      -> "per-line tax rates"
// R5 per-line rounding, half up to the cent, then lines are added.        -> "rounds half up per line", "per-line rounding differs from total rounding"
// R6 invalid input throws RangeError.                                     -> "invalid input" block

describe('calculateInvoice', () => {
  test('R1: returns all four fields with defaults for an empty options object', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(invoice).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
  });

  test('R1: options may be omitted', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('R2: exact cents for 1.15 * 3 (float would drift)', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(345);
    expect(invoice.totalCents).toBe(345);
  });

  test('R2: exact cents for many small prices', () => {
    const items = Array.from({ length: 10 }, () => ({ unitPrice: 0.1, quantity: 1 }));
    expect(calculateInvoice(items).subtotalCents).toBe(100);
  });

  test('R3: discount reduces the taxable base', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('R3: discount with 2-decimal percentage', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 });
    expect(invoice.discountCents).toBe(1250);
    expect(invoice.totalCents).toBe(8750);
  });

  test('R3: 100% discount yields zero total', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('R4: per-line tax rates are applied independently', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 150, totalCents: 3150 });
  });

  test('R4: fractional tax rate 8.25%', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
  });

  test('R5: rounds half up to the cent on a line', () => {
    // 0.05 * 1 at 50% tax = 2.5 cents -> 3 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(3);
  });

  test('R5: half-up on the discount too', () => {
    // 10.05 at 50% discount = 502.5 cents -> discount 503
    const invoice = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(503);
    expect(invoice.totalCents).toBe(502);
  });

  test('R5: rounding is applied per line, then lines are added', () => {
    // Each line tax is 0.5 cents -> rounds to 1 each, so 2 cents total.
    // Aggregating first would give 1 cent (1.0 cents total tax on 2 cents at 25%).
    const invoice = calculateInvoice([
      { unitPrice: 0.02, quantity: 1, taxRatePercent: 25 },
      { unitPrice: 0.02, quantity: 1, taxRatePercent: 25 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('R5: per-line rounding differs from total rounding', () => {
    // Line 1: 0.10 at 15% = 1.5 cents -> 2. Line 2: 0.10 at 15% -> 2. Sum 4.
    // Rounding the summed 0.20 at 15% = 3 cents would differ.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 15 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 15 },
    ]);
    expect(invoice.taxCents).toBe(4);
  });

  describe('R6: invalid input throws RangeError', () => {
    test.each([
      ['negative unitPrice', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unitPrice', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unitPrice', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unitPrice with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['tax rate above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])],
      ['tax rate with 3 decimals', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }])],
      ['discount below 0', () => calculateInvoice([], { discountPercent: -0.01 })],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 100.01 })],
      ['discount NaN', () => calculateInvoice([], { discountPercent: NaN })],
      ['items not an array', () => calculateInvoice(null as unknown as [])],
    ])('%s', (_name, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
