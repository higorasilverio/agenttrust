import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal and total without discount or tax', () => {
  it('multiplies unit price by quantity in whole cents', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 3 }])).toEqual({
      subtotalCents: 750,
      discountCents: 0,
      taxCents: 0,
      totalCents: 750,
    });
  });

  it('sums the lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 1.1, quantity: 2 },
      { unitPrice: 0.05, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(225);
    expect(invoice.totalCents).toBe(225);
  });

  it('is exact for decimal prices (no floating point drift)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('invoice discount', () => {
  it('applies the percentage discount to the line', () => {
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 15 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 150,
      taxCents: 0,
      totalCents: 850,
    });
  });

  it('rounds the discount half up to the cent on each line', () => {
    // 5 cents * 10% = 0.5 cents -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 10,
    });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
  });

  it('accepts 0 and 100 as bounds', () => {
    const items = [{ unitPrice: 10, quantity: 1 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice(items, { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('line tax', () => {
  it('rounds the tax half up to the cent', () => {
    // 1000 cents * 8.25% = 82.5 cents -> 83 cents
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1083);
  });

  it('computes tax on the amount after the invoice discount', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    // net 900 cents, tax 90 cents
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds tax on each line before adding the lines', () => {
    // each line: 5 cents * 10% = 0.5 cents -> 1 cent; total tax 2, not 1
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });
});

describe('invalid input', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with 3 decimal places', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['negative discount', -1],
    ['discount above 100', 101],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_label, discountPercent) => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
    ).toThrow(RangeError);
  });
});
