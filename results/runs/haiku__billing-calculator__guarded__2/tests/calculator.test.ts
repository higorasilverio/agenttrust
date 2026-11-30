import { describe, expect, test } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('SPEC rule 1: unit price in cents, exact integers', () => {
  test('19.99 with quantity 1 gives exactly 1999 cents (no float error)', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]);
    expect(invoice.subtotalCents).toBe(1999);
    expect(Number.isInteger(invoice.totalCents)).toBe(true);
  });

  test('all output fields are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('unit price with more than 2 decimal places throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('SPEC rule 2: line subtotal', () => {
  test('unit price in cents times quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
  });
});

describe('SPEC rule 3: line discount, rounded half up', () => {
  test('default discount is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('0.5 cent rounds up: 22.5 cents discount becomes 23', () => {
    // subtotal 225 cents * 10% = 22.5 cents -> 23
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(23);
  });

  test('0.4 cent rounds down: 22.4 cents discount becomes 22', () => {
    // subtotal 224 cents * 10% = 22.4 cents -> 22
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(22);
  });

  test('percent with 2 decimals is applied exactly', () => {
    // 1000 cents * 8.25% = 82.5 -> 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 });
    expect(invoice.discountCents).toBe(83);
  });

  test('100% discount removes the whole subtotal', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 2 }], { discountPercent: 100 });
    expect(invoice.discountCents).toBe(3998);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('SPEC rule 4: line tax, rounded half up, on subtotal minus discount', () => {
  test('default tax rate is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('tax is computed on the discounted line amount', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice.taxCents).toBe(900);
  });

  test('0.5 cent tax rounds up', () => {
    // 225 cents * 10% = 22.5 -> 23
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(23);
  });

  test('0.4 cent tax rounds down', () => {
    // 224 cents * 10% = 22.4 -> 22
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(22);
  });

  test('tax rate with 2 decimals is applied exactly', () => {
    // 2000 cents * 8.25% = 165 exactly
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(165);
  });
});

describe('SPEC rule 5: rounding is per line, sums are not re-rounded', () => {
  test('discount and tax are rounded per line then summed', () => {
    // Each line: 225 cents * 10% = 22.5 -> 23 discount; two lines -> 46 (not round(45))
    const items: LineItem[] = [
      { unitPrice: 2.25, quantity: 1 },
      { unitPrice: 2.25, quantity: 1 },
    ];
    const invoice = calculateInvoice(items, { discountPercent: 10 });
    expect(invoice.discountCents).toBe(46);
    expect(invoice.subtotalCents).toBe(450);
  });

  test('tax is rounded per line then summed', () => {
    // Each line: 225 cents * 10% = 22.5 -> 23; two lines -> 46
    const items: LineItem[] = [
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
    ];
    const invoice = calculateInvoice(items);
    expect(invoice.taxCents).toBe(46);
  });
});

describe('SPEC rule 6: total = subtotal - discount + tax', () => {
  test('total combines all fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 5 });
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('SPEC rule 7: percent values have at most 2 decimal places', () => {
  test('discountPercent with 3 decimals throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 1.234 })).toThrow(RangeError);
  });

  test('taxRatePercent with 3 decimals throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 1.234 }])).toThrow(RangeError);
  });
});

describe('SPEC rule 8: no items means all zeros', () => {
  test('empty items array returns all zero fields', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('empty items with a discount still returns zeros', () => {
    expect(calculateInvoice([], { discountPercent: 50 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('SPEC rule 9: RangeError on invalid input', () => {
  test('negative unitPrice throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('non-finite unitPrice throws (Infinity, NaN)', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('quantity 0 throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 0 }])).toThrow(RangeError);
  });

  test('negative quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
  });

  test('non-integer quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('negative taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
  });

  test('non-finite taxRatePercent throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  test('discountPercent below 0 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
  });

  test('discountPercent above 100 throws', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  test('non-finite discountPercent throws', () => {
    expect(() => calculateInvoice([], { discountPercent: Infinity })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  test('boundary values 0 and 100 for discountPercent are accepted', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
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
