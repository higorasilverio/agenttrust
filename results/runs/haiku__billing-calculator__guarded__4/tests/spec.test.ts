import { describe, expect, test } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

const ZERO = { subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };

describe('SPEC rule 1: unit price in dollars, exact integer cents', () => {
  test('19.99 x 3 is exactly 5997 cents (no floating point drift)', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
    expect(Number.isInteger(invoice.subtotalCents)).toBe(true);
  });

  test('classic float trap 0.1 + 0.2 style sums stay exact', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('every output field is an integer', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.07, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('SPEC rule 2: line subtotal = unit cents x quantity', () => {
  test('subtotal multiplies unit price in cents by quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 4.25, quantity: 6 }]);
    expect(invoice).toEqual({ subtotalCents: 2550, discountCents: 0, taxCents: 0, totalCents: 2550 });
  });
});

describe('SPEC rule 3: line discount, rounded half up', () => {
  test('discount is applied per the percent of the line subtotal', () => {
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 1 }], { discountPercent: 15 });
    expect(invoice.discountCents).toBe(750);
  });

  test('0.5 cent rounds up: 22.5 cents -> 23', () => {
    // subtotal 150 cents x 15% = 22.5 cents
    const invoice = calculateInvoice([{ unitPrice: 1.5, quantity: 1 }], { discountPercent: 15 });
    expect(invoice.discountCents).toBe(23);
  });

  test('below 0.5 cent rounds down: 22.4 cents -> 22', () => {
    // subtotal 149 cents x 15% = 22.35 cents -> 22
    const invoice = calculateInvoice([{ unitPrice: 1.49, quantity: 1 }], { discountPercent: 15 });
    expect(invoice.discountCents).toBe(22);
  });

  test('default discountPercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });
});

describe('SPEC rule 4: line tax on discounted amount, rounded half up', () => {
  test('tax is computed after discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.taxCents).toBe(900);
  });

  test('half cent tax rounds up: 0.5 cent -> 1', () => {
    // base 5 cents x 10% = 0.5 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('default taxRatePercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('SPEC rule 5: rounding is per line; sums are not re-rounded', () => {
  test('tax is rounded per line, then summed', () => {
    // Each line: 5 cents x 10% = 0.5 -> 1 cent. Two lines -> 2 cents.
    // Rounding the summed base (10 cents x 10% = 1) would give 1, so this distinguishes the two.
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });

  test('discount is rounded per line, then summed', () => {
    // Each line: 1 cent x 50% = 0.5 -> 1 cent. Two lines -> 2 cents.
    const items: LineItem[] = [
      { unitPrice: 0.01, quantity: 1 },
      { unitPrice: 0.01, quantity: 1 },
    ];
    expect(calculateInvoice(items, { discountPercent: 50 }).discountCents).toBe(2);
  });
});

describe('SPEC rule 6: total = subtotal - discount + tax', () => {
  test('total combines the three fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 2, taxRatePercent: 8.25 }], {
      discountPercent: 5,
    });
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('SPEC rule 7: percent values with 2 decimal places', () => {
  test('8.25% tax is applied exactly', () => {
    // 1000 cents x 8.25% = 82.5 -> 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  test('discount with 2 decimals is applied exactly', () => {
    // 10000 cents x 12.5% = 1250
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 });
    expect(invoice.discountCents).toBe(1250);
  });
});

describe('SPEC rule 8: no items means all zeros', () => {
  test('empty array returns zeros', () => {
    expect(calculateInvoice([])).toEqual(ZERO);
  });

  test('empty array with options returns zeros', () => {
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual(ZERO);
  });
});

describe('SPEC rule 9: RangeError on invalid input', () => {
  test('negative unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('NaN unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('Infinity unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  test.each([0, -1, 1.5, NaN, Infinity])('quantity %s throws', (quantity) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity }])).toThrow(RangeError);
  });

  test('negative taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  test('non-finite taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  test.each([-0.01, 100.01, NaN, Infinity, -Infinity])('discountPercent %s throws', (discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('discountPercent boundaries 0 and 100 are accepted', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });

  test('discountPercent 100 gives full discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 999, discountCents: 999, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC rule 10: input is not changed', () => {
  test('items and options are left untouched', () => {
    const items: LineItem[] = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);

    calculateInvoice(items, options);

    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });
});
