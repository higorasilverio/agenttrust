import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: per-line tax', () => {
  it('applies each line\'s own tax rate, defaulting to 0%', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(2000);
    expect(invoice.taxCents).toBe(83); // 82.5 cents rounds half up to 83
    expect(invoice.totalCents).toBe(2083);
  });

  it('rounds half up to the cent on each line before summing the lines', () => {
    // Each line's tax is 0.5 cents, which rounds up to 1 cent per line: 2 cents total.
    // Rounding the aggregate (1 cent) would be wrong.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(22);
  });
});

describe('calculateInvoice: discount', () => {
  it('applies the invoice discount to each line before tax', () => {
    // 100.00 less 10% = 90.00; tax 8.25% of 90.00 = 7.425 -> 743 cents (not 825 cents, which is tax on the undiscounted line).
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('rounds the discount half up to the cent on each line', () => {
    // 0.05 at 10% = 0.5 cents, rounds up to 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });

  it('applies no discount when discountPercent is omitted', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).discountCents).toBe(0);
  });
});

describe('calculateInvoice: invalid input', () => {
  it.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unitPrice with more than 2 decimal places', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([-0.01, 100.01, NaN, Infinity])('throws RangeError for discountPercent %s', (discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  it('accepts the boundary values 0 and 100 for discountPercent', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('accepts a zero unitPrice and a zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('calculateInvoice: totals in exact cents', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('converts dollar prices to whole cents without float drift', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point; the invoice must be exactly 30 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('sums the lines into the subtotal and total when there is no tax or discount', () => {
    const invoice = calculateInvoice([
      { unitPrice: 19.99, quantity: 2 },
      { unitPrice: 5, quantity: 1 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 4498,
      discountCents: 0,
      taxCents: 0,
      totalCents: 4498,
    });
  });
});
