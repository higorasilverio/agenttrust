import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('returns a zero invoice for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('sums unit price times quantity in exact cents', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(invoice.subtotalCents).toBe(30 + 3998);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(4028);
  });
});

describe('tax', () => {
  it('rounds the line tax half up to the cent', () => {
    // 10.00 at 8.25% = 82.5 cents -> 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
    expect(invoice.totalCents).toBe(1000 + 83);
  });

  it('rounds each line separately before adding the lines', () => {
    // each line: 0.05 at 10% = 0.5 cent -> 1 cent, so two lines give 2 cents
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  it('does not lose cents to binary floating point', () => {
    // 1.15 * 100 is 114.99999... in floating point; exact value is 115 cents
    // 115 cents at 10% = 11.5 -> 12
    const invoice = calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.subtotalCents).toBe(115);
    expect(invoice.taxCents).toBe(12);
  });

  it('uses a different tax rate per line', () => {
    // 10.00 at 10% = 100; 5.00 at 0% = 0
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 5, quantity: 1 },
    ]);
    expect(invoice.taxCents).toBe(100);
  });
});

describe('discount', () => {
  it('applies the discount to each line before tax', () => {
    // 10.00 less 10% = 9.00; tax 8.25% of 9.00 = 74.25 -> 74
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.subtotalCents).toBe(1000);
    expect(invoice.discountCents).toBe(100);
    expect(invoice.taxCents).toBe(74);
    expect(invoice.totalCents).toBe(1000 - 100 + 74);
  });

  it('rounds the line discount half up to the cent', () => {
    // 0.05 less 10% = 0.5 cent discount -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(4);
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
    ['tax rate above 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_name, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['negative discount', -1],
    ['discount above 100', 100.5],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_name, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
      RangeError,
    );
  });

  it('accepts a 100 percent discount', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 });
    expect(invoice.totalCents).toBe(0);
  });
});
