import { describe, expect, test } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('SPEC rule 1: exact integer cents', () => {
  test('rule 1: 19.99 x 3 is exactly 5997 cents, no float drift', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
    expect(Number.isInteger(invoice.subtotalCents)).toBe(true);
  });

  test('rule 1: 0.1 x 3 sums to exactly 30 cents (classic float trap)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  test('rule 1: every output field is an integer', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.29, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('SPEC rule 2: line subtotal', () => {
  test('rule 2: subtotal = unit price in cents x quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 4.25, quantity: 4 }]);
    expect(invoice.subtotalCents).toBe(1700);
  });
});

describe('SPEC rule 3: line discount rounded half up', () => {
  test('rule 3: default discountPercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('rule 3: 22.5 cents rounds up to 23', () => {
    // subtotal 225 cents x 10% = 22.5 cents
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(23);
  });

  test('rule 3: 22.4 cents rounds down to 22', () => {
    // subtotal 224 cents x 10% = 22.4 cents
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(22);
  });
});

describe('SPEC rule 4: line tax rounded half up', () => {
  test('rule 4: default taxRatePercent is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('rule 4: tax is computed on subtotal minus discount', () => {
    // (1000 - 100) x 10% = 90
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.taxCents).toBe(90);
  });

  test('rule 4: tax 0.5 cent rounds up to 1', () => {
    // (5 cents) x 10% = 0.5 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('rule 4: tax 0.4 cent rounds down to 0', () => {
    // (4 cents) x 10% = 0.4 cents
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('SPEC rule 5: rounding is per line, sums are not re-rounded', () => {
  test('rule 5: two lines each rounding 0.5 cent up give 2 cents, not 1', () => {
    const items: LineItem[] = [
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ];
    const invoice = calculateInvoice(items);
    expect(invoice.taxCents).toBe(2);
  });

  test('rule 5: discount per line, summed without extra rounding', () => {
    // each line: 5 cents x 10% = 0.5 -> 1 cent; total 2 cents
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(2);
  });
});

describe('SPEC rule 6: total formula', () => {
  test('rule 6: total = subtotal - discount + tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
});

describe('SPEC rule 7: percent values with 2 decimals', () => {
  test('rule 7: 8.25% tax on 1000 cents = 82.5 -> 83', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  test('rule 7: 8.25% discount on 1000 cents = 82.5 -> 83', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 });
    expect(invoice.discountCents).toBe(83);
  });
});

describe('SPEC rule 8: no items', () => {
  test('rule 8: empty items returns all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('rule 8: empty items with a discount still returns all zeros', () => {
    expect(calculateInvoice([], { discountPercent: 50 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('SPEC rule 9: RangeError on invalid input', () => {
  test.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['zero quantity', [{ unitPrice: 1, quantity: 0 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -2 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['Infinity taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.POSITIVE_INFINITY }]],
  ] as const)('rule 9: throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice([...items])).toThrow(RangeError);
  });

  test.each([
    ['discount below 0', -0.01],
    ['discount above 100', 100.01],
    ['NaN discount', Number.NaN],
    ['Infinity discount', Number.POSITIVE_INFINITY],
  ])('rule 9: throws RangeError for %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('rule 9: discount boundaries 0 and 100 are allowed', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    const full = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 });
    expect(full.totalCents).toBe(0);
  });
});

describe('SPEC rule 10: input is not changed', () => {
  test('rule 10: items and options are not mutated', () => {
    const items: LineItem[] = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsBefore = structuredClone(items);
    const optionsBefore = structuredClone(options);

    calculateInvoice(items, options);

    expect(items).toEqual(itemsBefore);
    expect(options).toEqual(optionsBefore);
  });
});
