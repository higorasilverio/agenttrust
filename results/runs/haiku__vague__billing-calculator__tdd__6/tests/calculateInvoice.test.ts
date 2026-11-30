import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: basic totals', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('converts dollar prices to whole cents exactly (no float drift)', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('sums line subtotals with no discount and no tax', () => {
    const invoice = calculateInvoice([
      { unitPrice: 19.99, quantity: 2 },
      { unitPrice: 0.05, quantity: 4 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 3998 + 20,
      discountCents: 0,
      taxCents: 0,
      totalCents: 4018,
    });
  });
});

describe('calculateInvoice: invalid input', () => {
  const bad = (items: Parameters<typeof calculateInvoice>[0], options = {}) =>
    () => calculateInvoice(items, options);

  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with 3 decimal places', [{ unitPrice: 0.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_name, items) => {
    expect(bad(items)).toThrow(RangeError);
  });

  it.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_name, discountPercent) => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  it('accepts the boundary values', () => {
    expect(() =>
      calculateInvoice(
        [{ unitPrice: 0, quantity: 0, taxRatePercent: 0 }, { unitPrice: 0.01, quantity: 1 }],
        { discountPercent: 100 },
      ),
    ).not.toThrow();
    expect(() => calculateInvoice([], { discountPercent: 0 })).not.toThrow();
  });
});

describe('calculateInvoice: discount and tax', () => {
  it('applies the invoice discount to each line before tax', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // discount 1.00 -> 9.00 taxable -> tax 0.90 -> total 9.90
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('uses each line own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(100 + 100);
    expect(invoice.totalCents).toBe(3000 + 200);
  });

  it('rounds half up on each line (0.5 cent tax becomes 1 cent)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(6);
  });

  it('rounds half up, not to even (12.5 cents becomes 13)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice.taxCents).toBe(13);
  });

  it('rounds the discount half up on each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    // discount 0.5 cent -> 1 cent; discounted line is 4 cents
    expect(invoice).toEqual({
      subtotalCents: 5,
      discountCents: 1,
      taxCents: 0,
      totalCents: 4,
    });
  });

  it('rounds tax per line and then adds the lines (not on the invoice total)', () => {
    // Each line tax is 0.5 cent -> 1 cent each -> 2 cents.
    // Rounding the summed tax (1 cent) would give a different answer.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  it('computes exact tax with fractional rates', () => {
    // 19.99 * 3 = 59.97; tax 8.25% = 4.947525 -> 4.95 -> 495 cents
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 495,
      totalCents: 6492,
    });
  });

  it('a 100% discount removes the whole line and its tax', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 2, taxRatePercent: 8 }],
      { discountPercent: 100 },
    );
    expect(invoice).toEqual({
      subtotalCents: 2000,
      discountCents: 2000,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
