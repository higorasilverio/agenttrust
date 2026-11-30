import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: subtotal in exact whole cents', () => {
  it('multiplies unit price (dollars) by quantity into cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('is exact where binary floating point is not (0.10 * 3)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('returns all zeros for an empty invoice with default options', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('treats a missing taxRatePercent as 0 and a missing options argument as no discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });
});

describe('calculateInvoice: per-line tax with half-up rounding', () => {
  it('applies a line tax rate and rounds half up to the cent', () => {
    // 0.05 * 1 = 5 cents; 5 * 10% = 0.5 cents -> rounds up to 1 cent
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 1,
      totalCents: 6,
    });
  });

  it('supports fractional tax rates exactly (8.25%)', () => {
    // 1000 cents * 8.25% = 82.5 cents -> rounds half up to 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1083);
  });

  it('rounds each line separately before summing the tax', () => {
    // Each line: 5 cents * 10% = 0.5 -> 1 cent, so the total tax is 2 cents.
    // Rounding the aggregate (10 cents * 10% = 1 cent) would be wrong.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  it('uses each line’s own tax rate', () => {
    // 1000 * 10% = 100; 2000 * 5% = 100 -> tax 200
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(200);
    expect(invoice.totalCents).toBe(3200);
  });
});

describe('calculateInvoice: invoice discount applied to each line before tax', () => {
  it('reduces each line by the discount, then taxes the discounted amount', () => {
    // 1000 cents, 10% off -> 100 discount, net 900, tax 10% of 900 = 90
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds the line discount half up to the cent', () => {
    // 10.05 dollars = 1005 cents, 50% off -> 502.5 -> discount 503, net 502
    const invoice = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(invoice.discountCents).toBe(503);
    expect(invoice.totalCents).toBe(502);
  });

  it('rounds a sub-cent discount half up (5 cents, 10% off -> 0.5 -> 1 cent)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 10,
    });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });

  it('computes tax on the discounted line, rounding the tax per line', () => {
    // 5 cents, 10% off -> discount 1 (0.5 rounded up), net 4, tax 10% of 4 = 0.4 -> 0
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(4);
  });

  it('accepts 0% and 100% discounts', () => {
    const items = [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1100);
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('calculateInvoice: totals', () => {
  it('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 12.34, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 0 },
        { unitPrice: 5.5, quantity: 2, taxRatePercent: 20 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };

  it.each([
    ['negative unit price', [{ ...ok, unitPrice: -1 }], {}],
    ['NaN unit price', [{ ...ok, unitPrice: Number.NaN }], {}],
    ['Infinite unit price', [{ ...ok, unitPrice: Number.POSITIVE_INFINITY }], {}],
    ['unit price with more than 2 decimal places', [{ ...ok, unitPrice: 1.005 }], {}],
    ['negative quantity', [{ ...ok, quantity: -1 }], {}],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }], {}],
    ['NaN quantity', [{ ...ok, quantity: Number.NaN }], {}],
    ['negative tax rate', [{ ...ok, taxRatePercent: -1 }], {}],
    ['NaN tax rate', [{ ...ok, taxRatePercent: Number.NaN }], {}],
    ['discount below 0', [ok], { discountPercent: -0.01 }],
    ['discount above 100', [ok], { discountPercent: 100.01 }],
    ['NaN discount', [ok], { discountPercent: Number.NaN }],
  ])('rejects %s', (_label, items, options) => {
    expect(() => calculateInvoice(items as never, options)).toThrow(RangeError);
  });
});
