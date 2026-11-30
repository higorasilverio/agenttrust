import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// One block per SPEC.md rule. Test names start with "rule N:" so each rule can be traced.

describe('SPEC rules', () => {
  test('rule 1: unit prices are exact cents with no floating point error', () => {
    // 0.1 + 0.2 is 0.30000000000000004 in floats; cents must be exactly 30.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(Number.isInteger(invoice.subtotalCents)).toBe(true);
    expect(Number.isInteger(invoice.totalCents)).toBe(true);
  });

  test('rule 1: every output field is an integer number of cents', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 7.5 },
    );
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('rule 2: line subtotal is unit price in cents times quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
    expect(invoice.totalCents).toBe(5997);
  });

  test('rule 3: line discount is rounded half up to a whole cent (22.5 -> 23)', () => {
    // 2.25 -> 225 cents; 10% of 225 = 22.5 -> 23
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(23);
  });

  test('rule 3: line discount rounds down below half (22.4 -> 22)', () => {
    // 2.24 -> 224 cents; 10% of 224 = 22.4 -> 22
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(22);
  });

  test('rule 3: default discountPercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('rule 4: line tax is rounded half up (8.25% of 1000 cents = 82.5 -> 83)', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  test('rule 4: line tax rounds half up on a .5 result (22.5 -> 23)', () => {
    // 2.25 -> 225 cents; 10% tax = 22.5 -> 23
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(23);
  });

  test('rule 4: tax is charged on the discounted amount, not the subtotal', () => {
    // subtotal 10000, discount 1000, tax 10% of 9000 = 900
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.taxCents).toBe(900);
  });

  test('rule 4: default taxRatePercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 2 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('rule 5: rounding is per line and sums are not rounded again', () => {
    // Each line discount is 22.5 -> 23 cents. Summing two rounded lines gives 46,
    // not round(45) = 45, so the sum must be 46.
    const invoice = calculateInvoice(
      [
        { unitPrice: 2.25, quantity: 1 },
        { unitPrice: 2.25, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.subtotalCents).toBe(450);
    expect(invoice.discountCents).toBe(46);
  });

  test('rule 5: tax sums are per line, not rounded on the total', () => {
    // Each line tax is 22.5 -> 23 cents. Sum is 46.
    const invoice = calculateInvoice([
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(46);
  });

  test('rule 6: totalCents = subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 10 },
    );
    // subtotal 450, discount 46, tax per line = (225 - 23) * 10% = 20.2 -> 20, so tax 40
    // total = 450 - 46 + 40 = 444
    expect(invoice.taxCents).toBe(40);
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
    expect(invoice.totalCents).toBe(444);
  });

  test('rule 7: percent values with 2 decimal places are honored exactly (8.25)', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    // 10000 cents * 8.25% = 825 exactly
    expect(invoice.taxCents).toBe(825);
  });

  test('rule 8: no items means every field is 0', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  test('rule 8: no items with a discount option still returns all zeros', () => {
    expect(calculateInvoice([], { discountPercent: 50 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('rule 9: throws RangeError for invalid input', () => {
    test.each([-1, NaN, Infinity, -Infinity])('unitPrice %s', (unitPrice) => {
      expect(() => calculateInvoice([{ unitPrice, quantity: 1 }])).toThrow(RangeError);
    });

    test.each([0, -1, 1.5, NaN, Infinity])('quantity %s', (quantity) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity }])).toThrow(RangeError);
    });

    test.each([-1, NaN, Infinity, -Infinity])('taxRatePercent %s', (taxRatePercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent }])).toThrow(RangeError);
    });

    test.each([-1, 101, NaN, Infinity, -Infinity])('discountPercent %s', (discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
    });

    test('discountPercent boundaries 0 and 100 are accepted', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
    });
  });

  test('rule 10: does not change the input', () => {
    const items = [
      { unitPrice: 2.25, quantity: 2, taxRatePercent: 10 },
      { unitPrice: 19.99, quantity: 1 },
    ];
    const options = { discountPercent: 10 };
    const itemsBefore = structuredClone(items);
    const optionsBefore = structuredClone(options);

    calculateInvoice(items, options);

    expect(items).toEqual(itemsBefore);
    expect(options).toEqual(optionsBefore);
  });
});
