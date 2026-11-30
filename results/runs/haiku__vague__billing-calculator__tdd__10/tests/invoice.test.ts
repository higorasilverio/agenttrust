import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('validation', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }], {}],
    ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }], {}],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }], {}],
    ['discount below 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['discount above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
  ])('throws RangeError for %s', (_name, items, options) => {
    expect(() => calculateInvoice(items, options)).toThrow(RangeError);
  });

  it('accepts a 100% discount and a zero quantity', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 5, quantity: 0 }], { discountPercent: 100 }),
    ).not.toThrow();
  });
});

describe('tax', () => {
  it('taxes the discounted line amount', () => {
    // 10.00 less 10% = 9.00; 10% tax on 9.00 = 0.90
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

  it('supports fractional tax rates such as 8.25%', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(825);
    expect(invoice.totalCents).toBe(10825);
  });

  it('rounds tax half up per line, then adds the lines', () => {
    // Each line: 5 cents * 10% = 0.5 cent -> 1 cent per line, so 2 total.
    // Taxing the whole invoice instead would give 10 cents * 10% = 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });
});

describe('discount', () => {
  it('applies the invoice discount to each line', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 9000,
    });
  });

  it('rounds a line discount half up to the cent', () => {
    // 5 cents * 10% = 0.5 cent -> rounds up to 1
    const invoice = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });
});

describe('subtotal', () => {
  it('computes exact whole-cent subtotal from dollar prices (no float drift)', () => {
    // 0.1 + 0.2 style drift must not appear: 19.99 * 3 = 59.97 exactly
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('sums multiple lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('returns zero totals for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
