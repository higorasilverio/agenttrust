import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// SPEC requirement map (see individual test names):
// R1 calculateInvoice(items, options) is exported and returns an Invoice.
// R2 Result is exact whole cents (no binary float drift).
// R3 Invoice discount is applied to each line before tax.
// R4 Each line uses its own tax rate.
// R5 Rounding is half up to the cent per line, then lines are added.
// R6 Invalid input throws RangeError.
// R7 Defaults: discountPercent 0, taxRatePercent 0.

describe('R1: API shape', () => {
  test('returns an Invoice object with the four cent fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(invoice).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
  });

  test('accepts an empty item list and returns zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R2: exact whole cents', () => {
  test('0.1 + 0.1 + 0.1 dollars is exactly 30 cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  test('19.99 x 3 with 8.25% tax is exact', () => {
    // subtotal 5997 cents; tax = 5997 * 0.0825 = 494.7525 -> 495
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 5997, discountCents: 0, taxCents: 495, totalCents: 6492 });
  });

  test('returned values are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.07, quantity: 13, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('R3: discount applied before tax', () => {
  test('10% discount reduces the taxable base', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('tax is not charged on the discounted-away amount', () => {
    const noDiscount = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }]);
    const withDiscount = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }], { discountPercent: 50 });
    expect(withDiscount.taxCents).toBe(noDiscount.taxCents / 2);
  });
});

describe('R4: each line has its own tax rate', () => {
  test('two lines with different rates are taxed separately', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 20000, discountCents: 0, taxCents: 1500, totalCents: 21500 });
  });

  test('a line without taxRatePercent is untaxed while others are taxed', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(100);
  });
});

describe('R5: half-up rounding per line, then sum', () => {
  test('tax of exactly half a cent rounds up', () => {
    // 0.05 * 50% = 2.5 cents -> 3
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('discount of exactly half a cent rounds up', () => {
    // 0.05 * 50% discount = 2.5 cents -> 3 discount, leaving 2
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('rounding happens per line, not on the aggregate', () => {
    // Each line: 0.01 * 50% = 0.5 cents -> 1 cent each, total 2.
    // Aggregate 0.02 * 50% = 1 cent would give 1, so this proves per-line rounding.
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('line totals are summed after per-line rounding', () => {
    // Subtotal 3 cents. Line tax: 0.5 -> 1, 0.5 -> 1, 0 -> 0. Sum 2. Total 3 + 2 = 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 3, discountCents: 0, taxCents: 2, totalCents: 5 });
  });

  test('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 3, taxRatePercent: 7.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 13 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('R6: invalid input throws RangeError', () => {
  test('negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('Infinity unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  test('unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  test('fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  test('negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  test('tax rate above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  test('discount below 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -0.1 })).toThrow(RangeError);
  });

  test('discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  test('discount NaN', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  test('items is not an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });

  test('item is not an object', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(RangeError);
  });
});

describe('R7: defaults', () => {
  test('omitted options means no discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('omitted taxRatePercent means no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('explicit zero discount and zero tax match defaults', () => {
    const defaults = calculateInvoice([{ unitPrice: 12.34, quantity: 2 }]);
    const explicit = calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 0 }], { discountPercent: 0 });
    expect(explicit).toEqual(defaults);
  });
});
