import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md):
//  R1 calculateInvoice(items, options) is the single exported entry point
//  R2 prices are dollars, result is exact whole cents
//  R3 invoice discount is applied to each line before tax
//  R4 each line has its own tax rate
//  R5 each line is rounded half up to the cent, then lines are added
//  R6 invalid input throws RangeError
//  R7 defaults: discountPercent 0, taxRatePercent 0

describe('R1: entry point', () => {
  test('calculateInvoice is exported as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  test('options argument may be omitted', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }])).toEqual({
      subtotalCents: 100,
      discountCents: 0,
      taxCents: 0,
      totalCents: 100,
    });
  });

  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R2: exact whole-cent results', () => {
  test('0.1 * 3 is exactly 30 cents (no float drift)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('0.07 + 0.01 style prices stay exact', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.07, quantity: 1 },
      { unitPrice: 0.01, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(8);
  });

  test('all returned values are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('totalCents = subtotal - discount + tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('R3: discount applied per line before tax', () => {
  test('discount reduces the taxable base', () => {
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 25,
    });
    // gross 10000, discount 2500, net 7500, tax 1500
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 2500, taxCents: 1500, totalCents: 9000 });
  });

  test('discount applies to each line independently', () => {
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

  test('discount of 100% zeroes the invoice', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(invoice).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
});

describe('R4: per-line tax rates', () => {
  test('each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(1500);
    expect(invoice.totalCents).toBe(21500);
  });

  test('fractional tax rate such as 8.25% is applied exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    // 1000 * 8.25% = 82.5 -> rounds half up to 83
    expect(invoice.taxCents).toBe(83);
  });
});

describe('R5: half-up rounding per line, then sum', () => {
  test('tax is rounded half up on each line', () => {
    // 5 cents * 10% = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('rounding happens per line, not on the summed total', () => {
    // Each line: 0.5 cent tax -> 1 cent; two lines -> 2 cents.
    // Summing first would give 1 cent (0.5 + 0.5 = 1.0).
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('discount is rounded half up on each line', () => {
    // 5 cents * 50% = 2.5 cents -> discount 3 cents, net 2 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('tax is computed on the rounded discounted line amount', () => {
    // gross 5, discount 2.5 -> 3, net 2, tax 2 * 10% = 0.2 -> 0
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 50,
    });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });
});

describe('R6: invalid input throws RangeError', () => {
  test.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['unitPrice with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
    ['NaN taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
  ])('%s', (_label, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  test.each([
    ['discountPercent above 100', 101],
    ['negative discountPercent', -1],
    ['NaN discountPercent', Number.NaN],
  ])('%s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('non-array items throws RangeError', () => {
    expect(() => calculateInvoice(null as never)).toThrow(RangeError);
  });

  test('a single invalid line makes the whole call throw', () => {
    expect(() =>
      calculateInvoice([
        { unitPrice: 1, quantity: 1 },
        { unitPrice: -1, quantity: 1 },
      ]),
    ).toThrow(RangeError);
  });
});

describe('R7: defaults', () => {
  test('omitted discountPercent defaults to 0', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], {}).discountCents).toBe(0);
  });

  test('omitted taxRatePercent defaults to 0', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});
