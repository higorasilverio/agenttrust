import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums unit price times quantity in exact whole cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 2.5, quantity: 2 }]);
    expect(invoice.subtotalCents).toBe(500);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(500);
  });

  it('avoids floating point drift (0.1 * 3 is exactly 30 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });
});

describe('invoice discount', () => {
  it('applies the discount percent to each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.subtotalCents).toBe(1000);
    expect(invoice.discountCents).toBe(100);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(900);
  });

  it('rounds each line discount half up to the cent', () => {
    // 5 cents at 50% off is 2.5 cents, which rounds up to 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });
});

describe('line tax', () => {
  it('charges tax on the discounted line amount, not the gross amount', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.taxCents).toBe(900); // 10% of 9000
    expect(invoice.totalCents).toBe(9900);
  });

  it('supports fractional tax rates such as 8.25%', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83); // 82.5 cents rounds half up
    expect(invoice.totalCents).toBe(1083);
  });

  it('rounds tax half up on each line and then sums the lines', () => {
    // Each line: 5 cents at 50% is 2.5 cents, rounds to 3 cents. Two lines give 6, not 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.totalCents).toBe(16);
  });

  it('uses each line own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(100 + 100);
    expect(invoice.totalCents).toBe(3000 + 200);
  });
});

describe('invalid input', () => {
  const ok = { unitPrice: 1, quantity: 1 };

  it.each([
    ['negative unit price', [{ ...ok, unitPrice: -1 }], {}],
    ['NaN unit price', [{ ...ok, unitPrice: NaN }], {}],
    ['infinite unit price', [{ ...ok, unitPrice: Infinity }], {}],
    ['unit price with more than 2 decimals', [{ ...ok, unitPrice: 1.005 }], {}],
    ['negative quantity', [{ ...ok, quantity: -1 }], {}],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }], {}],
    ['NaN quantity', [{ ...ok, quantity: NaN }], {}],
    ['negative tax rate', [{ ...ok, taxRatePercent: -1 }], {}],
    ['NaN tax rate', [{ ...ok, taxRatePercent: NaN }], {}],
    ['discount below 0', [ok], { discountPercent: -1 }],
    ['discount above 100', [ok], { discountPercent: 100.5 }],
    ['NaN discount', [ok], { discountPercent: NaN }],
  ])('throws RangeError for %s', (_name, items, options) => {
    expect(() => calculateInvoice(items, options)).toThrow(RangeError);
  });

  it('accepts the boundary values 0 and 100 for discount', () => {
    expect(calculateInvoice([ok], { discountPercent: 0 }).totalCents).toBe(100);
    expect(calculateInvoice([ok], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('accepts an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
