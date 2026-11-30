import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: exact whole-cent results', () => {
  test('prices in dollars are converted to whole cents without float drift', () => {
    // 0.1 + 0.2 style drift must not appear: 0.10 * 3 is exactly 30 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('a single line with a fractional-cent-free price multiplies exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 7 }]);
    expect(invoice.subtotalCents).toBe(13993);
  });

  test('every returned field is an integer number of cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 3.33, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('an empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: discount applies to each line before tax', () => {
  test('discount reduces the taxable base', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('discount is applied per line, not to the invoice total', () => {
    // Line A: 50.00 with 10% off -> 45.00, tax 0%.
    // Line B: 50.00 with 10% off and 10% tax -> 45.00 taxed to 4.50.
    const invoice = calculateInvoice(
      [
        { unitPrice: 50, quantity: 1 },
        { unitPrice: 50, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.taxCents).toBe(450);
    expect(invoice.totalCents).toBe(9000 + 450);
  });

  test('default discount is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('a 100% discount leaves no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 40, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 8000, discountCents: 8000, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('different lines use different rates', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(invoice.taxCents).toBe(50 + 200);
    expect(invoice.totalCents).toBe(2000 + 250);
  });

  test('a line without taxRatePercent is taxed at 0', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(100);
  });

  test('decimal tax rates such as 8.25% are exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });
});

describe('SPEC: half-up rounding per line, then sum the lines', () => {
  test('tax of exactly half a cent rounds up', () => {
    // 5 cents at 10% = 0.5 cents -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('per-line rounding differs from rounding the total, and per-line wins', () => {
    // Each line: 0.05 * 10% = 0.005 -> rounds up to 1 cent, so two lines give 2 cents.
    // Rounding the combined 10 cents once would give only 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('discount of exactly half a cent rounds up', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });

  test('rounding is half up, not banker\'s rounding', () => {
    // 2.5 cents -> 3 cents (banker\'s rounding would give 2).
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('values below half a cent round down', () => {
    // 0.04 * 10% = 0.004 cents -> 0.
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 9.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  const bad = (items: unknown, options?: unknown) => () =>
    calculateInvoice(items as Parameters<typeof calculateInvoice>[0], options as Parameters<typeof calculateInvoice>[1]);

  test('items that is not an array', () => {
    expect(bad('nope')).toThrow(RangeError);
  });

  test('NaN, Infinity, and negative prices', () => {
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('prices with more than 2 decimal places', () => {
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('quantity that is negative or not an integer', () => {
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  test('negative or non-finite tax rate', () => {
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
  });

  test('discount outside 0 to 100', () => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  test('a valid invoice does not throw at the boundaries', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 100 })).not.toThrow();
  });
});
