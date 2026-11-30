import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal, tax and total with no discount', () => {
    const result = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }]);
    expect(result).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 200,
      totalCents: 2200,
    });
  });

  it('applies the discount to each line before tax', () => {
    // 3 x $10.00 = 3000c; 10% discount = 300c; net 2700c; 8.25% tax = 222.75c -> 223c
    const result = calculateInvoice(
      [{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(result).toEqual({
      subtotalCents: 3000,
      discountCents: 300,
      taxCents: 223,
      totalCents: 2923,
    });
  });

  it('rounds half up on the discount of a line', () => {
    // 5c * 50% = 2.5c -> 3c discount; net 2c; no tax
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds half up on the tax of each line before adding lines', () => {
    // Each line: 25c * 50% = 12.5c -> 13c tax. Summed per line = 26c (not 25c).
    const result = calculateInvoice([
      { unitPrice: 0.25, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.25, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result).toEqual({
      subtotalCents: 50,
      discountCents: 0,
      taxCents: 26,
      totalCents: 76,
    });
  });

  it('is exact for values that floating point handles poorly', () => {
    // 0.1 + 0.2 style errors must not leak into cents
    const result = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(result.subtotalCents).toBe(50);
    expect(result.totalCents).toBe(50);
  });

  it('accepts a discount of 0 and 100', () => {
    const items = [{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1069);
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 999,
      discountCents: 999,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('defaults options when omitted', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }])).toEqual(
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], {}),
    );
  });

  describe('invalid input', () => {
    const bad = (fn: () => unknown) => expect(fn).toThrow(RangeError);

    it('rejects a non-array items argument', () => {
      bad(() => calculateInvoice(null as unknown as never[]));
    });

    it('rejects negative or non-finite unit prices', () => {
      bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
      bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
      bad(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]));
    });

    it('rejects unit prices with more than 2 decimal places', () => {
      bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    });

    it('rejects non-integer or negative quantities', () => {
      bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
      bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
      bad(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }]));
    });

    it('rejects negative or non-finite tax rates', () => {
      bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
      bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]));
    });

    it('rejects discounts outside 0 to 100', () => {
      bad(() => calculateInvoice([], { discountPercent: -0.01 }));
      bad(() => calculateInvoice([], { discountPercent: 100.01 }));
      bad(() => calculateInvoice([], { discountPercent: NaN }));
    });
  });
});
