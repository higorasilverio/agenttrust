import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: prices and totals in whole cents', () => {
  // Req: prices come in dollars; result exact in whole cents.
  test('converts dollar prices to exact cents (no float drift)', () => {
    // 0.1 + 0.2 style drift would show up here if we summed floats.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(50);
    expect(invoice.totalCents).toBe(50);
  });

  // Req: unitPrice has at most 2 decimal places.
  test('accepts prices with 2 decimal places and rejects more', () => {
    expect(calculateInvoice([{ unitPrice: 1.99, quantity: 1 }]).subtotalCents).toBe(199);
    expect(calculateInvoice([{ unitPrice: 1.5, quantity: 1 }]).subtotalCents).toBe(150);
    expect(() => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('empty items produce a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('defaults: no discount and no tax when options are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 4, quantity: 2 }])).toEqual({
      subtotalCents: 800,
      discountCents: 0,
      taxCents: 0,
      totalCents: 800,
    });
  });
});

describe('SPEC: discount applied to each line before tax', () => {
  test('discount is subtracted before tax is computed on each line', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 30, quantity: 1, taxRatePercent: 0 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice).toEqual({ subtotalCents: 4000, discountCents: 2000, taxCents: 50, totalCents: 2050 });
  });

  test('discount of 0 and 100 are valid bounds', () => {
    const items = [{ unitPrice: 12.34, quantity: 2, taxRatePercent: 7 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
    const full = calculateInvoice(items, { discountPercent: 100 });
    expect(full.discountCents).toBe(2468);
    expect(full.taxCents).toBe(0);
    expect(full.totalCents).toBe(0);
  });

  test('discount outside 0..100 throws RangeError', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: Number.NaN })).toThrow(RangeError);
  });
});

describe('SPEC: per-line tax rates', () => {
  test('each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(invoice.taxCents).toBe(1000 + 2000);
    expect(invoice.totalCents).toBe(23000);
  });

  test('fractional tax rate such as 8.25% is exact', () => {
    // 8.25% of $19.99 = 164.9175 cents -> 165
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(165);
    expect(invoice.totalCents).toBe(1999 + 165);
  });

  test('taxRatePercent must be finite and >= 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Number.POSITIVE_INFINITY }])).toThrow(
      RangeError,
    );
  });
});

describe('SPEC: rounding half up to the cent on each line, then add lines', () => {
  test('exact half rounds up (tax)', () => {
    // 5 cents * 10% = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('exact half rounds up (discount)', () => {
    // 1 cent * 50% = 0.5 cent discount -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(0);
  });

  test('rounding happens per line, not on the invoice total', () => {
    // Each line's tax is 0.5 cent -> rounds to 1 cent each, so total tax is 2 cents.
    // Rounding the summed 1 cent of tax would give a different answer.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('rounding happens per line for discount as well', () => {
    // Each line discount 0.5 cent -> 1 cent each, total 2 cents.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.01, quantity: 1 },
        { unitPrice: 0.01, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice.discountCents).toBe(2);
  });

  test('tax on a discounted line is rounded after the discount', () => {
    // net = 1 cent after 50% of 2 cents; 1 cent * 50% = 0.5 -> 1 cent tax
    const invoice = calculateInvoice([{ unitPrice: 0.02, quantity: 1, taxRatePercent: 50 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 2, discountCents: 1, taxCents: 1, totalCents: 2 });
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('negative or non-finite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('quantity must be a non-negative integer', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: Number.NaN }])).toThrow(RangeError);
  });

  test('items must be an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });
});
