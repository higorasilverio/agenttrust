import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('computes exact whole-cent subtotal from dollar prices (no float drift)', () => {
    // 0.1 + 0.2 in floating point is not 0.3; must still be exact in cents.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(30);
  });

  it('multiplies unit price by quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
    expect(invoice.totalCents).toBe(5997);
  });
});

describe('empty invoice', () => {
  it('returns all zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('validation', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with more than 2 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
  ])('throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_label, discountPercent) => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
    ).toThrow(RangeError);
  });

  it('accepts a 100% discount and zero price', () => {
    const invoice = calculateInvoice([{ unitPrice: 0, quantity: 1 }], { discountPercent: 100 });
    expect(invoice.totalCents).toBe(0);
  });
});

describe('tax', () => {
  it('applies tax to the discounted line amount, not the list amount', () => {
    // 100.00 less 10% = 90.00; 8.25% of 90.00 = 7.425 -> 743 cents (half up)
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.taxCents).toBe(743);
    expect(invoice.totalCents).toBe(9743);
  });

  it('rounds tax half up on each line before summing lines', () => {
    // Each line: 0.01 * 50% = 0.5 cents -> 1 cent per line, so 2 total.
    // Rounding the aggregate (1.0 cent) would wrongly give 1.
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.subtotalCents).toBe(2);
    expect(invoice.totalCents).toBe(4);
  });

  it('uses a per-line tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(invoice.taxCents).toBe(100);
    expect(invoice.totalCents).toBe(2100);
  });
});

describe('discount', () => {
  it('applies the invoice discount to each line', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1 }, { unitPrice: 5, quantity: 2 }],
      { discountPercent: 10 },
    );
    expect(invoice.subtotalCents).toBe(2000);
    expect(invoice.discountCents).toBe(200);
    expect(invoice.totalCents).toBe(1800);
  });

  it('rounds each line discount half up to the cent', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents (half up)
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });
});
