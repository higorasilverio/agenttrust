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

  it('sums a single line with no discount and no tax', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 2 }])).toEqual({
      subtotalCents: 900,
      discountCents: 0,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('uses default options when none are given', () => {
    const items = [{ unitPrice: 10, quantity: 1, taxRatePercent: 5 }];
    expect(calculateInvoice(items)).toEqual(calculateInvoice(items, {}));
  });

  it('avoids floating point drift on classic decimal values', () => {
    // 1.1 * 3 is 3.3000000000000003 in floating point.
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
    // 0.1 + 0.2 style accumulation must still be exact.
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(result.subtotalCents).toBe(30);
    expect(result.totalCents).toBe(30);
  });

  it('satisfies total = subtotal - discount + tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 6 },
      ],
      { discountPercent: 12.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });
});

describe('calculateInvoice: discounts', () => {
  it('applies the discount to each line and rounds half up', () => {
    // 0.05 * 50% = 0.025 dollars = 2.5 cents -> 3 cents discount.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds a non-exact discount down when below half a cent', () => {
    // 10.01 * 10% = 100.1 cents -> 100 cents.
    const result = calculateInvoice([{ unitPrice: 10.01, quantity: 1 }], { discountPercent: 10 });
    expect(result.discountCents).toBe(100);
    expect(result.totalCents).toBe(901);
  });

  it('accepts a 0% and 100% discount', () => {
    const items = [{ unitPrice: 3.33, quantity: 3 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(999);
    expect(calculateInvoice(items, { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('calculateInvoice: tax', () => {
  it('rounds half up on a single line: 0.15 at 50% tax is 7.5 cents -> 8', () => {
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 50 }])).toEqual({
      subtotalCents: 15,
      discountCents: 0,
      taxCents: 8,
      totalCents: 23,
    });
  });

  it('rounds tax per line, not on the invoice total', () => {
    // Each line: 0.05 * 10% = 0.5 cents -> 1 cent. Two lines -> 2 cents.
    // Rounding the combined 0.10 * 10% = 1 cent would give a different answer.
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(result.taxCents).toBe(2);
    expect(result.totalCents).toBe(12);
  });

  it('applies the discount before tax', () => {
    // 100.00 with 10% off -> 90.00 net; 10% tax on 90.00 -> 9.00.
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

  it('supports tax rates with more than two decimals', () => {
    // 100.00 * 8.125% = 8.125 dollars = 812.5 cents -> 813 cents.
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.125 }]).taxCents).toBe(
      813,
    );
  });

  it('gives each line its own tax rate', () => {
    const result = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(result.taxCents).toBe(200);
    expect(result.totalCents).toBe(2200);
  });
});

describe('calculateInvoice: invalid input', () => {
  const invalid: Array<[string, () => unknown]> = [
    ['non-array items', () => calculateInvoice(null as unknown as never[])],
    ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
    ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
    ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
    ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
    ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
    ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
    ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
    ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
    ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
    ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
    ['negative discount', () => calculateInvoice([], { discountPercent: -0.5 })],
    ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
  ];

  it.each(invalid)('throws RangeError for %s', (_label, fn) => {
    expect(fn).toThrow(RangeError);
  });
});
