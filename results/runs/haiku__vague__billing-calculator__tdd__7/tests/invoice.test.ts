import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice: totals in whole cents', () => {
  it('sums unitPrice * quantity across lines as exact cents', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10.5, quantity: 2 },
      { unitPrice: 0.29, quantity: 3 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 2100 + 87,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2187,
    });
  });
});

describe('calculateInvoice: per-line tax', () => {
  it('applies each line its own tax rate, rounding half up to the cent', () => {
    // 10.00 at 8.25% = 82.5 cents -> 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1000 + 83);
  });

  it('computes tax exactly (no floating-point drift)', () => {
    // 19.99 * 8.25% = 164.9175 cents -> 165
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(165);
  });

  it('rounds tax per line and then adds the lines', () => {
    // Each line: 0.15 at 10% = 1.5 cents -> 2 cents. Sum = 4 (not 3).
    const invoice = calculateInvoice([
      { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(4);
  });
});

describe('calculateInvoice: invoice discount', () => {
  it('discounts each line before tax', () => {
    // 10.00 with 10% discount -> 9.00 taxable; 10% tax -> 90 cents
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('taxes the discounted amount, not the original price', () => {
    // 10.00 -> 9.00 after discount; 8.25% of 900 cents = 74.25 -> 74 (not 83)
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.taxCents).toBe(74);
  });

  it('rounds each line discount half up to the cent', () => {
    // 0.15 with 50% discount = 7.5 cents of discount -> 8; taxable 7 cents
    const invoice = calculateInvoice([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(8);
    expect(invoice.totalCents).toBe(15 - 8);
  });
});

describe('calculateInvoice: defaults and boundaries', () => {
  it('defaults to no discount and no tax when options and rates are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 3.2, quantity: 2 }])).toEqual({
      subtotalCents: 640,
      discountCents: 0,
      taxCents: 0,
      totalCents: 640,
    });
  });

  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a 100% discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(invoice.totalCents).toBe(0);
  });
});

describe('calculateInvoice: invalid input', () => {
  const ok = { unitPrice: 1, quantity: 1 };

  it.each([
    ['negative unitPrice', [{ ...ok, unitPrice: -1 }], {}],
    ['NaN unitPrice', [{ ...ok, unitPrice: NaN }], {}],
    ['Infinity unitPrice', [{ ...ok, unitPrice: Infinity }], {}],
    ['unitPrice with more than 2 decimal places', [{ ...ok, unitPrice: 1.005 }], {}],
    ['negative quantity', [{ ...ok, quantity: -1 }], {}],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }], {}],
    ['NaN quantity', [{ ...ok, quantity: NaN }], {}],
    ['negative taxRatePercent', [{ ...ok, taxRatePercent: -1 }], {}],
    ['NaN taxRatePercent', [{ ...ok, taxRatePercent: NaN }], {}],
    ['negative discountPercent', [ok], { discountPercent: -1 }],
    ['discountPercent above 100', [ok], { discountPercent: 101 }],
    ['NaN discountPercent', [ok], { discountPercent: NaN }],
  ])('throws RangeError for %s', (_name, items, options) => {
    expect(() => calculateInvoice(items as LineItem[], options)).toThrow(RangeError);
  });
});
