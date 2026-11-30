import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: prices in dollars, exact whole-cent result', () => {
  test('converts dollar prices to exact cents (no float drift)', () => {
    // 0.1 + 0.2 style drift must not leak into the result.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('a one-cent price is represented exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(87);
  });

  test('result fields are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.99, quantity: 3, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const v of Object.values(invoice)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  test('empty items produce a zero invoice', () => {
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

  test('discount defaults to 0 when options are omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 5 }]);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.taxCents).toBe(50);
  });

  test('discountPercent 0 and 100 are accepted', () => {
    const none = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 });
    expect(none.totalCents).toBe(1000);
    const all = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(all).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  test('line discount rounds half up before tax is computed', () => {
    // gross 5 cents, 50% discount = 2.5 -> 3 cents discount, net 2 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.subtotalCents).toBe(5);
    expect(invoice.totalCents).toBe(2);
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('different rates on different lines are each applied', () => {
    const invoice = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 5000, discountCents: 0, taxCents: 350, totalCents: 5350 });
  });

  test('fractional tax percentages are exact (8.25%)', () => {
    // 8.25% of 1000 cents = 82.5 -> 83 (half up)
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1083);
  });

  test('missing tax rate means no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('SPEC: accounting rounding — half up per line, then add lines', () => {
  test('tax rounds half up on a half-cent', () => {
    // 5 cents at 50% = 2.5 -> 3
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('rounding is per line, not on the invoice total', () => {
    // Each line tax is 2.5 -> 3, so the sum is 6, not round(5.0) = 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
  });

  test('rounds half up, not half to even', () => {
    // 2.5 cents -> 3 (half-to-even would give 2)
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
  });

  test('values just under .5 round down', () => {
    // 4 cents at 12.5% = 0.5 -> 1 ; 3 cents at 12.5% = 0.375 -> 0
    const up = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 12.5 }]);
    const down = calculateInvoice([{ unitPrice: 0.03, quantity: 1, taxRatePercent: 12.5 }]);
    expect(up.taxCents).toBe(1);
    expect(down.taxCents).toBe(0);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('items must be an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });

  test('each item must be an object', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  test('negative unit price is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('unit price with more than 2 decimals is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('non-finite unit price is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  test('negative or fractional quantity is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('negative tax rate is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  test('NaN tax rate is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  test('discount above 100 is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  test('negative discount is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  test('non-finite discount is rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });
});
