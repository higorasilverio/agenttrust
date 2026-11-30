import { describe, it, expect } from 'vitest';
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

  it('sums line subtotals in cents without floating point drift', () => {
    // 0.1 + 0.2 in floats is 0.30000000000000004; cents must be exact.
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(result).toEqual({ subtotalCents: 30, discountCents: 0, taxCents: 0, totalCents: 30 });
  });

  it('applies the invoice discount to each line before tax', () => {
    // 10.00 * 10% = 1.00 discount; taxable 9.00 at 10% = 0.90 tax.
    const result = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });

  it('uses a separate tax rate per line', () => {
    const result = calculateInvoice([
      { unitPrice: 5, quantity: 2, taxRatePercent: 10 }, // 10.00 -> 1.00 tax
      { unitPrice: 3, quantity: 1, taxRatePercent: 5 }, // 3.00 -> 0.15 tax
    ]);
    expect(result).toEqual({ subtotalCents: 1300, discountCents: 0, taxCents: 115, totalCents: 1415 });
  });

  it('rounds half up to the cent on a line', () => {
    // 0.50 at 1% discount = 0.5 cent -> rounds up to 1 cent discount.
    const discounted = calculateInvoice([{ unitPrice: 0.5, quantity: 1 }], { discountPercent: 1 });
    expect(discounted.discountCents).toBe(1);
    expect(discounted.totalCents).toBe(49);

    // 0.10 at 8.25% tax = 0.825 cent -> 1 cent.
    const taxed = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]);
    expect(taxed.taxCents).toBe(1);
  });

  it('rounds each line before adding lines, not the invoice total', () => {
    // Each line tax is 0.05 * 10% = 0.5 cent -> 1 cent, so two lines give 2 cents.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('handles a zero discount and zero tax explicitly', () => {
    expect(
      calculateInvoice([{ unitPrice: 1.23, quantity: 3, taxRatePercent: 0 }], { discountPercent: 0 }),
    ).toEqual({ subtotalCents: 369, discountCents: 0, taxCents: 0, totalCents: 369 });
  });

  it('allows a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 7.5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 }),
    ).toEqual({ subtotalCents: 1500, discountCents: 1500, taxCents: 0, totalCents: 0 });
  });

  it('accepts a quantity of zero', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount below 0', () => calculateInvoice([], { discountPercent: -1 })],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 100.5 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
      ['items not an array', () => calculateInvoice(null as unknown as [])],
    ])('rejects %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
