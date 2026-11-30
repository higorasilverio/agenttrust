import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: totals without discount or tax', () => {
  it('converts a single line from dollars to cents', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('sums the subtotal of several lines', () => {
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(result.subtotalCents).toBe(30 + 3998);
    expect(result.totalCents).toBe(30 + 3998);
  });

  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('does not suffer float error for prices like 0.29', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]).subtotalCents).toBe(87);
  });
});

describe('calculateInvoice: invoice discount', () => {
  it('applies the discount percentage to the line subtotal', () => {
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('rounds the discount half up to the cent', () => {
    // 5 cents at 10% = 0.5 cents -> 1 cent
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(result.discountCents).toBe(1);
    expect(result.totalCents).toBe(4);
  });

  it('rounds the discount per line, then adds the lines', () => {
    // Each line: 5 cents at 10% = 0.5 -> 1 cent, so 2 total (not round(10 cents * 10%) = 1)
    const result = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(result.discountCents).toBe(2);
    expect(result.totalCents).toBe(8);
  });

  it('allows a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 3.33, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('calculateInvoice: per-line tax', () => {
  it('applies the line tax rate', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 80,
      totalCents: 1080,
    });
  });

  it('rounds the tax half up to the cent', () => {
    // 1000 cents at 8.25% = 82.5 cents -> 83 cents
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  it('charges tax on the discounted line, not the list price', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('uses each line own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(50 + 200);
    expect(result.totalCents).toBe(3000 + 250);
  });

  it('rounds tax per line, then adds the lines', () => {
    // Each line: 5 cents at 10% = 0.5 -> 1 cent, so 2 total (not round(10 cents * 10%) = 1)
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('defaults the tax rate to 0 when omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('calculateInvoice: input validation', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with more than 2 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['discount above 100', 101],
    ['negative discount', -0.5],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
      RangeError,
    );
  });
});
