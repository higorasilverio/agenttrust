import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: exact cents from dollar prices', () => {
  it('sums unit price times quantity in whole cents without float drift', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point; must be exactly 30 cents.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }])).toEqual({
      subtotalCents: 30,
      discountCents: 0,
      taxCents: 0,
      totalCents: 30,
    });
  });

  it('handles a typical two-decimal price', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('uses no discount and no tax when options and rates are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });
});

describe('calculateInvoice: discount and tax', () => {
  it('applies the invoice discount to each line before tax', () => {
    // 100.00 with 10% discount -> 90.00 net, then 10% tax on 90.00 -> 9.00.
    // Taxing first would give a different total (tax 10.00, then discount 11.00 -> 99.00).
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('applies each line its own tax rate', () => {
    expect(
      calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
      ]),
    ).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 200,
      totalCents: 3200,
    });
  });

  it('supports fractional tax rates such as 8.25%', () => {
    // 1000 cents * 8.25% = 82.5 cents -> rounds half up to 83.
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('supports fractional discount percentages', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 })).toEqual({
      subtotalCents: 10000,
      discountCents: 1250,
      taxCents: 0,
      totalCents: 8750,
    });
  });
});

describe('calculateInvoice: rounding', () => {
  it('rounds a half cent up on tax (not to even)', () => {
    // 5 cents * 10% = 0.5 cents -> 1 cent. Banker's rounding would give 0.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
  });

  it('rounds a half cent up on discount (not to even)', () => {
    expect(
      calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 }).discountCents,
    ).toBe(1);
  });

  it('rounds each line to the cent before adding lines (not the sum)', () => {
    // Each line's tax is 0.5 cents -> 1 cent each -> 2 cents total.
    // Summing first would give 1.0 cent -> 1 cent.
    expect(
      calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]),
    ).toEqual({
      subtotalCents: 10,
      discountCents: 0,
      taxCents: 2,
      totalCents: 12,
    });
  });

  it('rounds each line discount before adding lines (not the sum)', () => {
    // Each line discount is 0.5 cents -> 1 cent each -> 2 cents total.
    expect(
      calculateInvoice(
        [
          { unitPrice: 0.05, quantity: 1 },
          { unitPrice: 0.05, quantity: 1 },
        ],
        { discountPercent: 10 },
      ),
    ).toEqual({
      subtotalCents: 10,
      discountCents: 2,
      taxCents: 0,
      totalCents: 8,
    });
  });
});

describe('calculateInvoice: invalid input', () => {
  const invalid: [string, unknown[], unknown?][] = [
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['unit price with three decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
    ['discount above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['negative discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['NaN discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: Number.NaN }],
  ];

  it.each(invalid)('throws RangeError for %s', (_name, items, options) => {
    expect(() =>
      calculateInvoice(items as Parameters<typeof calculateInvoice>[0], options as never),
    ).toThrow(RangeError);
  });

  it('accepts boundary values 0 and 100 for discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});
