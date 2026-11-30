import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: exact whole-cent amounts from dollar prices', () => {
  test('converts dollar prices to exact cents (no float drift)', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('handles 19.99 x 3 exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
  });

  test('every returned amount is an integer', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.23, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('empty items produce a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: defaults', () => {
  test('discount defaults to 0 when options are omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('discount defaults to 0 when options object is empty', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(invoice.discountCents).toBe(0);
  });

  test('tax rate defaults to 0 when taxRatePercent is omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(1000);
  });
});

describe('SPEC: discount applied to each line before tax', () => {
  test('discount reduces the taxable base', () => {
    // 100.00 with 10% off = 90.00, then 10% tax on 90.00 = 9.00
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('discount is computed per line, not on the invoice total', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    // each line: 5 cents * 50% = 2.5 cents -> rounds half up to 3 cents
    expect(invoice.discountCents).toBe(6);
    expect(invoice.subtotalCents).toBe(10);
  });
});

describe('SPEC: per-line tax rates', () => {
  test('each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    // subtotal: 10000 + 5000 + 2000 = 17000
    // tax: 10000 * 10% = 1000, 5000 * 0% = 0, 2000 * 5% = 100
    expect(invoice).toEqual({ subtotalCents: 17000, discountCents: 0, taxCents: 1100, totalCents: 18100 });
  });

  test('fractional tax rate 8.25% is exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
  });
});

describe('SPEC: per-line rounding is half up, then lines are summed', () => {
  test('tax rounds half up on a single line', () => {
    // 5 cents * 10% = 0.5 cents -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('tax below half a cent rounds down', () => {
    // 4 cents * 10% = 0.4 cents -> 0
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('rounding happens per line, not on the aggregate', () => {
    // each line tax is 0.5 cents -> 1 cent each, so 2 cents total.
    // Aggregating first would give 10 cents * 10% = 1 cent instead.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  test('discount rounds half up on a single line', () => {
    // 5 cents * 10% = 0.5 cents -> 1 cent discount
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('infinite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }])).toThrow(RangeError);
  });

  test('negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  test('fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  test('discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
  });

  test('negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  test('discount of exactly 100 is allowed', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});
