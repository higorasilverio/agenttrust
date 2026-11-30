import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Maps to SPEC.md: "Prices come in dollars; the result must be exact, in whole cents."
describe('exact whole-cent arithmetic', () => {
  test('float-sensitive prices sum exactly (0.1 * 3 is 30 cents, not 30.000000000000004)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice).toEqual({ subtotalCents: 30, discountCents: 0, taxCents: 0, totalCents: 30 });
  });

  test('1.15 * 3 is exactly 345 cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(345);
  });

  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('results are always whole numbers', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

// Maps to SPEC.md: "The invoice discount is applied to each line before tax."
describe('discount before tax', () => {
  test('acceptance-style: 10% off 100 with 10% tax gives 900 tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('tax is computed on the discounted line, not the gross line', () => {
    // Gross tax would be 2000 * 10% = 200; discounted tax is 1800 * 10% = 180.
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice.taxCents).toBe(180);
    expect(invoice.totalCents).toBe(1980);
  });
});

// Maps to SPEC.md: "Each line has its own tax rate."
describe('per-line tax rates', () => {
  test('each line is taxed at its own rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(1000 + 250);
    expect(invoice.totalCents).toBe(15000 + 1250);
  });

  test('missing taxRatePercent means 0% tax on that line', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(invoice.taxCents).toBe(1000);
  });

  test('fractional tax rate 8.25% is applied exactly', () => {
    // 1000 cents * 8.25% = 82.5 cents -> rounds half up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });
});

// Maps to SPEC.md: "The accounting system rounds half up to the cent on each line and then adds the lines."
describe('per-line half-up rounding', () => {
  test('tax rounds half up on each line before summing', () => {
    // Each line: 5 cents * 50% = 2.5 cents -> 3 cents. Sum = 6.
    // (Rounding the aggregate 10 cents * 50% = 5 would be wrong.)
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
  });

  test('discount rounds half up on each line', () => {
    // 5 cents * 50% = 2.5 cents -> discount 3 cents, net 2 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('a rounded-up discount is not reversed by tax on the same line', () => {
    // Gross 5 cents, discount 3 (rounded), net 2, tax 10% of 2 = 0.2 -> 0.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  test('exact half on tax rounds up, not to even', () => {
    // 1 cent * 50% = 0.5 -> 1 cent (half up). Banker's rounding would give 0.
    const invoice = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(1);
  });
});

// Maps to SPEC.md: "Invalid input should throw a RangeError."
describe('invalid input throws RangeError', () => {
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
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  test.each([
    ['discountPercent above 100', 100.5],
    ['negative discountPercent', -1],
    ['NaN discountPercent', Number.NaN],
  ])('%s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });
});

// Maps to SPEC.md: discount range "0 to 100. Default 0."
describe('discount bounds and defaults', () => {
  test('discountPercent 0 and 100 are both accepted', () => {
    const none = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 });
    expect(none.discountCents).toBe(0);
    const full = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 });
    expect(full).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  test('omitted options default to no discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });
});
