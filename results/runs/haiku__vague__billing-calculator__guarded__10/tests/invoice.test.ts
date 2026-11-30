import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: prices are exact whole cents', () => {
  test('0.10 x 3 is exactly 30 cents (no float drift)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('all result fields are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('empty item list yields zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('quantity 0 contributes nothing', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('SPEC: discount is applied to each line before tax', () => {
  test('discount reduces the taxable base', () => {
    // 100.00 with 10% discount -> 90.00 taxed at 10% -> 9.00
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('discount of 100% gives zero tax and zero total', () => {
    const invoice = calculateInvoice([{ unitPrice: 42, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 8400, discountCents: 8400, taxCents: 0, totalCents: 0 });
  });

  test('discount of 0 is the default', () => {
    const withDefault = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }]);
    const withZero = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 0 });
    expect(withDefault).toEqual(withZero);
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('different rates per line are applied to their own lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 20, quantity: 1 },
    ]);
    // tax: 10.00 + 2.50 + 0 = 12.50
    expect(invoice).toEqual({ subtotalCents: 17000, discountCents: 0, taxCents: 1250, totalCents: 18250 });
  });

  test('fractional rate 8.25% is exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
  });
});

describe('SPEC: each line rounds half up to the cent, then lines are added', () => {
  test('a half cent rounds up', () => {
    // 0.05 at 50% = 0.025 dollars = 2.5 cents -> 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('rounding happens per line, not on the total', () => {
    // Each line: 0.05 at 10% = 0.5 cents -> rounds up to 1 cent. Two lines -> 2 cents.
    // Rounding the combined 0.10 at 10% (1 cent) would give 1, so this distinguishes the two.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.subtotalCents).toBe(10);
  });

  test('discount on a line is rounded half up', () => {
    // 0.05 with 50% discount = 2.5 cents -> discount 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('exact half-cent tax on a quantity uses half up, not banker rounding', () => {
    // 0.25 x 2 = 50 cents at 1% = 0.5 cents -> 1 cent (banker's rounding would give 0)
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 2, taxRatePercent: 1 }]);
    expect(invoice.taxCents).toBe(1);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
    ['non-finite tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
  ])('%s', (_label, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  test.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', NaN],
  ])('%s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('items that is not an array throws RangeError', () => {
    expect(() => calculateInvoice(null as never)).toThrow(RangeError);
  });
});
