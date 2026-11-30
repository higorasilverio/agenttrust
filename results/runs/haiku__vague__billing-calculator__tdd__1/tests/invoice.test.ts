import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: basic totals in whole cents', () => {
  it('sums a single line with no tax and no discount', () => {
    expect(calculateInvoice([{ unitPrice: 3.5, quantity: 2 }])).toEqual({
      subtotalCents: 700,
      discountCents: 0,
      taxCents: 0,
      totalCents: 700,
    });
  });

  it('adds multiple lines', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 2.25, quantity: 4 },
    ]);
    expect(result.subtotalCents).toBe(1000 + 900);
    expect(result.totalCents).toBe(1900);
  });

  it('returns zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('calculateInvoice: per-line tax', () => {
  it('applies a fractional tax rate such as 8.25%', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 10000,
      discountCents: 0,
      taxCents: 825,
      totalCents: 10825,
    });
  });

  it('uses each line own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(100);
    expect(result.totalCents).toBe(2100);
  });

  it('rounds a half cent up on the line (2.5 cents becomes 3)', () => {
    // 0.25 dollars = 25 cents, 50% tax = 12.5 cents -> 13 (not banker\'s 12)
    const result = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(13);
  });

  it('rounds tax per line before adding the lines', () => {
    // Each line: 5 cents tax at 50% -> 2.5 cents -> 3 each, total 6 (not round(5) = 5)
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
  ])('rejects %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['discount above 100', 101],
    ['negative discount', -0.5],
    ['NaN discount', Number.NaN],
  ])('rejects %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
      RangeError,
    );
  });

  it('accepts the boundary values 0 and 100 for discount and 0 quantity', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 0 }], { discountPercent: 0 }),
    ).not.toThrow();
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }),
    ).not.toThrow();
  });
});

describe('calculateInvoice: exact whole-cent results', () => {
  it('avoids binary float drift (0.1 x 3 is exactly 30 cents)', () => {
    // Naive float math gives 0.30000000000000004 dollars.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('keeps 19.99 x 3 exact at 5997 cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
});

describe('calculateInvoice: discount applied per line before tax', () => {
  it('taxes the discounted amount, not the list price', () => {
    // 10.00 with 10% discount -> 9.00 taxed at 10% -> 0.90 tax
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  it('rounds the line discount half up (2.5 cents becomes 3)', () => {
    // 0.05 with 50% discount -> 2.5 cents discount -> 3; remaining 2 cents, no tax
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('sums the per-line discounts', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(result.discountCents).toBe(6);
    expect(result.totalCents).toBe(4);
  });

  it('a 100% discount leaves nothing to tax', () => {
    expect(
      calculateInvoice([{ unitPrice: 20, quantity: 3, taxRatePercent: 8 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 6000,
      discountCents: 6000,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
