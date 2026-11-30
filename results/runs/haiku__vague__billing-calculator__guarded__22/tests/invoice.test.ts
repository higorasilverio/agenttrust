import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: invoice calculation', () => {
  test('prices in dollars are converted to exact whole cents (no float drift)', () => {
    // 0.1 + 0.2 style drift would appear with naive float math.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 0.2, quantity: 1 }]);
    expect(invoice.subtotalCents).toBe(50);
    expect(invoice.totalCents).toBe(50);
  });

  test('discount is applied to each line before tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('each line has its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(100 + 50);
    expect(invoice.totalCents).toBe(2000 + 150);
  });

  test('tax rate with two decimals (8.25%) is exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });

  test('each line rounds half up to the cent before adding lines', () => {
    // Tax on 0.05 at 10% is 0.005 -> rounds half up to 1 cent per line; two lines -> 2 cents.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('half-up rounding applies to the discount per line', () => {
    // 0.05 * 50% = 0.025 -> 0.03 (half up)
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  test('tax is rounded per line, not on the grand total', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.subtotalCents).toBe(10);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  test('defaults: no discount, no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.5, quantity: 2 }]);
    expect(invoice).toEqual({ subtotalCents: 300, discountCents: 0, taxCents: 0, totalCents: 300 });
  });

  test('empty items yields zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('discount of 0 and 100 are accepted', () => {
    const full = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(full).toEqual({ subtotalCents: 999, discountCents: 999, taxCents: 0, totalCents: 0 });
    const none = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }], { discountPercent: 0 });
    expect(none.discountCents).toBe(0);
  });

  test('invalid input throws RangeError: negative price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('invalid input throws RangeError: price with more than 2 decimals', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('invalid input throws RangeError: non-finite price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  test('invalid input throws RangeError: bad quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('invalid input throws RangeError: negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  test('invalid input throws RangeError: discount out of 0..100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });
});
