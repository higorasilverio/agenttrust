import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: prices come in dollars, result is exact whole cents', () => {
  test('converts dollar prices to cents without float drift', () => {
    // 0.1 + 0.2 style drift must not leak into the result.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('returns integer cents for every field', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('handles large quantities exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.07, quantity: 1000000 }]);
    expect(invoice.subtotalCents).toBe(7000000);
  });

  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('SPEC: discount applied to each line before tax', () => {
  test('discount reduces the taxable base', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('default discount is 0 when options omitted or empty', () => {
    const items = [{ unitPrice: 5, quantity: 2 }];
    expect(calculateInvoice(items).discountCents).toBe(0);
    expect(calculateInvoice(items, {}).discountCents).toBe(0);
  });

  test('discount of 0 and 100 are both valid', () => {
    const items = [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1100);
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  test('line discount is rounded per line, not on the invoice total', () => {
    // Each line: 0.05 with 10% off = 0.005 discount -> rounds half up to 1 cent.
    // Two lines -> 2 cents. Invoice-level rounding would give only 1 cent.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(2);
    expect(invoice.totalCents).toBe(8);
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('tax is computed per line with that line rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(200 + 150);
    expect(invoice.totalCents).toBe(5000 + 350);
  });

  test('fractional tax rate such as 8.25% is exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });

  test('missing tax rate means no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('SPEC: accounting rounding is half up to the cent on each line, then summed', () => {
  test('half-up rounding on tax (0.5 cent rounds up)', () => {
    // 0.05 * 10% = 0.005 dollars = 0.5 cents -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('half-up rounding is not banker rounding (2.5 cents -> 3)', () => {
    // 0.25 * 10% = 0.025 dollars = 2.5 cents -> 3 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('values just under half round down', () => {
    // 0.04 * 10% = 0.4 cents -> 0.
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('rounds per line then sums, not on the invoice total', () => {
    // Each line tax = 0.5 cent -> 1 cent. Two lines -> 2 cents.
    // Rounding the combined 0.10 base would give 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('discount and tax both rounded per line, half up', () => {
    // Line gross 5 cents, 10% discount = 0.5 -> 1 cent discount, net 4 cents,
    // tax 4 * 10% = 0.4 -> 0. Total 4 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('items must be an array', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
  });

  test('item must be an object', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(RangeError);
  });

  test.each([
    ['negative unit price', { unitPrice: -1, quantity: 1 }],
    ['NaN unit price', { unitPrice: Number.NaN, quantity: 1 }],
    ['Infinity unit price', { unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }],
    ['unit price with 3 decimals', { unitPrice: 1.005, quantity: 1 }],
    ['negative quantity', { unitPrice: 1, quantity: -1 }],
    ['fractional quantity', { unitPrice: 1, quantity: 1.5 }],
    ['NaN quantity', { unitPrice: 1, quantity: Number.NaN }],
    ['negative tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
    ['tax rate with 3 decimals', { unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }],
    ['NaN tax rate', { unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }],
  ])('rejects %s', (_label, item) => {
    expect(() => calculateInvoice([item])).toThrow(RangeError);
  });

  test.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', Number.NaN],
    ['discount with 3 decimals', 10.005],
  ])('rejects %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });
});
