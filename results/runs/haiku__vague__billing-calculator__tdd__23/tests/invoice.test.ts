import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: basics', () => {
  it('sums a single line into whole cents', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('is exact for prices that are inexact in binary floating point', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('returns all zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('uses no discount and no tax when options and tax rates are omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });
});

describe('calculateInvoice: tax', () => {
  it('applies a line tax rate given as a percent', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });

  it('rounds the line tax half up to the cent', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(3);
  });

  it('rounds tax per line before adding the lines', () => {
    // Each line's tax is 2.5 cents -> 3 cents, so the total is 6, not round(5).
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
  });

  it('lets each line use its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(invoice.taxCents).toBe(1000);
    expect(invoice.totalCents).toBe(15000 + 1000);
  });
});

describe('calculateInvoice: discount', () => {
  it('applies the invoice discount to the subtotal', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.subtotalCents).toBe(10000);
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.totalCents).toBe(9000);
  });

  it('rounds the line discount half up to the cent', () => {
    // 0.05 * 50% = 2.5 cents -> 3 cents discount, 2 cents remain
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('applies the discount before tax', () => {
    // 100.00 with 10% off -> 90.00 taxable; 8.25% of 90.00 = 7.425 -> 743 cents
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.taxCents).toBe(743);
    expect(invoice.totalCents).toBe(9000 + 743);
  });

  it('allows a 100% discount, leaving a zero total', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 42.5, quantity: 2, taxRatePercent: 7 }],
      { discountPercent: 100 },
    );
    expect(invoice.discountCents).toBe(8500);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('calculateInvoice: invalid input', () => {
  it.each([
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['unit price with more than 2 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_name, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  it.each([
    ['discount below 0', -1],
    ['discount above 100', 101],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_name, discountPercent) => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
    ).toThrow(RangeError);
  });
});
