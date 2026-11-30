import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md):
//  R1 prices are in dollars, result exact in whole cents      -> "R1: ..." tests
//  R2 discount applied to each line before tax                -> "R2: ..." tests
//  R3 each line has its own tax rate                          -> "R3: ..." tests
//  R4 per-line round half up to the cent, then lines are added -> "R4: ..." tests
//  R5 invalid input throws RangeError                         -> "R5: ..." tests

describe('R1: exact whole-cent amounts from dollar prices', () => {
  test('R1: converts dollar prices to cents without float drift', () => {
    // 0.1 + 0.2 style drift must not appear.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(50);
    expect(invoice.totalCents).toBe(50);
  });

  test('R1: sums line items in cents', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 2 },
      { unitPrice: 5.5, quantity: 1 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 2550, discountCents: 0, taxCents: 0, totalCents: 2550 });
  });

  test('R1: empty items produce a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('R1: quantity 0 contributes nothing', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }]);
    expect(invoice).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R2: discount applied to each line before tax', () => {
  test('R2: discount reduces the taxed base', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('R2: discount is applied per line, not on the invoice total', () => {
    // Line A: 10.00 with 10% discount -> 9.00 net, 0% tax.
    // Line B: 20.00 with 10% discount -> 18.00 net, 50% tax -> 9.00 tax.
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 20, quantity: 1, taxRatePercent: 50 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({ subtotalCents: 3000, discountCents: 300, taxCents: 900, totalCents: 3600 });
  });

  test('R2: a 100% discount zeroes the line and its tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 42, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 4200, discountCents: 4200, taxCents: 0, totalCents: 0 });
  });

  test('R2: default discount is 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(invoice.discountCents).toBe(0);
  });
});

describe('R3: each line has its own tax rate', () => {
  test('R3: tax rate applies only to its own line', () => {
    const invoice = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 40, quantity: 1 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 9000, discountCents: 0, taxCents: 200, totalCents: 9200 });
  });

  test('R3: fractional tax rate such as 8.25% is exact', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });

  test('R3: adds tax (acceptance example)', () => {
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 200, totalCents: 2200 });
  });
});

describe('R4: per-line round half up, then lines are added', () => {
  test('R4: tax of half a cent rounds up on the line', () => {
    // 0.05 * 10% = 0.005 dollars = 0.5 cents -> rounds up to 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('R4: exact half cent on discount rounds up', () => {
    // 0.05 * 10% discount = 0.5 cents -> discount 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });

  test('R4: rounding happens per line, so per-line results are summed', () => {
    // Each line's tax is 0.5 cents -> rounds to 1 each, total tax 2 cents.
    // Rounding the summed tax (1.0 cent) would give 1 instead.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  test('R4: a value just below half rounds down', () => {
    // 0.04 * 10% = 0.4 cents -> 0.
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('R4: totals equal subtotal - discount + tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('R5: invalid input throws RangeError', () => {
  test('R5: negative unit price throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('R5: non-finite unit price throws', () => {
    expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }])).toThrow(RangeError);
  });

  test('R5: unit price with more than 2 decimal places throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('R5: negative, fractional, or non-finite quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: Number.NaN }])).toThrow(RangeError);
  });

  test('R5: tax rate out of range or with too many decimals throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }])).toThrow(RangeError);
  });

  test('R5: discount out of range throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: Number.NaN })).toThrow(RangeError);
  });

  test('R5: non-array items throws', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });
});
