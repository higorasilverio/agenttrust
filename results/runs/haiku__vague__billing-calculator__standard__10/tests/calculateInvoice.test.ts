import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal without discount or tax by default', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('applies tax with an exact decimal rate (8.25%)', () => {
    // 100.00 * 8.25% = 8.25 exactly
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]),
    ).toEqual({ subtotalCents: 10000, discountCents: 0, taxCents: 825, totalCents: 10825 });
  });

  it('rounds half up on each line for tax', () => {
    // 0.05 * 10% = 0.005 -> 1 cent after half-up rounding
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents,
    ).toBe(1);
    // 0.04 * 10% = 0.004 -> 0
    expect(
      calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents,
    ).toBe(0);
    // 1.25 * 10% = 0.125 -> 13 cents (half up, not banker's rounding to 12)
    expect(
      calculateInvoice([{ unitPrice: 1.25, quantity: 1, taxRatePercent: 10 }]).taxCents,
    ).toBe(13);
  });

  it('rounds half up on each line for discount', () => {
    // 0.10 * 50% = 0.05 -> 5 cents
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 10,
      discountCents: 5,
      taxCents: 0,
      totalCents: 5,
    });
    // 0.05 * 50% = 0.025 -> 3 cents
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 }).discountCents,
    ).toBe(3);
  });

  it('applies discount before tax on each line', () => {
    // 10.00 with 10% discount -> 9.00, then 10% tax -> 0.90
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });

  it('sums per-line rounded amounts rather than rounding the total', () => {
    // Each line: 0.05 tax -> rounds to 1 cent; two lines -> 2 cents total,
    // whereas 0.10 total tax would be 1 cent if rounded once.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  it('uses each line\'s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 150, totalCents: 2150 });
  });

  it('handles a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 7 }], {
        discountPercent: 100,
      }),
    ).toEqual({ subtotalCents: 5997, discountCents: 5997, taxCents: 0, totalCents: 0 });
  });

  it('accepts fractional tax rates with decimals (e.g. 8.875%)', () => {
    // 100.00 * 8.875% = 8.875 -> 888 cents (half up at .5 boundary: 8.875 -> 8.88)
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.875 }]).taxCents,
    ).toBe(888);
  });

  it('throws RangeError for negative or non-finite unit prices', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for unit prices with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid quantities', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid tax rates', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(
      RangeError,
    );
  });

  it('throws RangeError for discounts outside 0..100', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });
});
