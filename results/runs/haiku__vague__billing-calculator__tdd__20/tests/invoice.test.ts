import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice basics', () => {
  it('sums line subtotals in whole cents with no discount or tax', () => {
    const invoice = calculateInvoice([
      { unitPrice: 1.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 350,
      discountCents: 0,
      taxCents: 0,
      totalCents: 350,
    });
  });

  it('rounds half up to the cent on tax for each line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents (half up)
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1083);
  });

  it('computes tax per line, not on the invoice total', () => {
    // Each line: 0.10 * 5% = 0.005 -> 1 cent, so 2 cents total.
    // Whole invoice: 0.20 * 5% = 0.01 -> 1 cent. Per-line must win.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(22);
  });

  it('applies the invoice discount to each line before tax', () => {
    // Line: 10.00 - 10% = 9.00 discount 1.00 -> tax on 9.00 at 8.25% = 0.7425 -> 74 cents.
    // (Tax on the gross 10.00 would be 83 cents, so this proves tax is after discount.)
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 74,
      totalCents: 974,
    });
  });

  it('rounds the per-line discount half up to the cent', () => {
    // 0.05 * 50% = 0.025 -> 3 cents (half up)
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }], {}],
    ['unit price with more than 2 decimals', [{ unitPrice: 1.001, quantity: 1 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }], {}],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }], {}],
    ['discount above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['negative discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['NaN discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
  ])('throws RangeError for %s', (_name, items, options) => {
    expect(() => calculateInvoice(items as never, options)).toThrow(RangeError);
  });

  it('accepts the boundary discounts 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(100);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('rounds exactly on decimal rates, not on binary floating-point approximations', () => {
    // 100.00 * 1.005% = 1.005 dollars = 100.5 cents -> 101 (half up).
    // 1.005 is not exact in binary floating point, so this guards the arithmetic.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 1.005 }]);
    expect(invoice.taxCents).toBe(101);
  });

  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
