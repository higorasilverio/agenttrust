import { describe, it, expect } from 'vitest';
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

  it('computes subtotal and tax with no discount', () => {
    // 10.00 x 3 = 3000 cents; tax 8.25% = 247.5 -> 248 (half up)
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]),
    ).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 248, totalCents: 3248 });
  });

  it('applies the discount before tax', () => {
    // 3000 cents, 10% discount = 300; taxable 2700; tax 8.25% = 222.75 -> 223
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }], {
        discountPercent: 10,
      }),
    ).toEqual({ subtotalCents: 3000, discountCents: 300, taxCents: 223, totalCents: 2923 });
  });

  it('treats a missing tax rate as zero', () => {
    expect(calculateInvoice([{ unitPrice: 1.99, quantity: 2 }])).toEqual({
      subtotalCents: 398,
      discountCents: 0,
      taxCents: 0,
      totalCents: 398,
    });
  });

  it('rounds half up on the discount per line', () => {
    // 5 cents, 50% discount = 2.5 -> 3 cents discount, 2 cents taxable
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds tax per line, not on the sum of lines', () => {
    // Each line: 5 cents x 10% = 0.5 -> 1 cent. Two lines -> 2 cents (not 1).
    expect(
      calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ]),
    ).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 2, totalCents: 12 });
  });

  it('supports different tax rates per line', () => {
    // 100 cents at 10% = 10; 100 cents at 0% = 0
    expect(
      calculateInvoice([
        { unitPrice: 1, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 1, quantity: 1, taxRatePercent: 0 },
      ]),
    ).toEqual({ subtotalCents: 200, discountCents: 0, taxCents: 10, totalCents: 210 });
  });

  it('handles a 100% discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 12.34, quantity: 2, taxRatePercent: 20 }], {
        discountPercent: 100,
      }),
    ).toEqual({ subtotalCents: 2468, discountCents: 2468, taxCents: 0, totalCents: 0 });
  });

  it('is exact for values where floating point would drift', () => {
    // 0.1 + 0.2 style drift must not appear: 0.10 x 3 = 30 cents exactly
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('accepts zero quantity and zero price', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 5, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['tax rate above 100', [{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }]],
      ['tax rate with 3 decimals', [{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }]],
      ['null item', [null as unknown as { unitPrice: number; quantity: number }]],
    ])('throws RangeError for %s', (_label, items) => {
      expect(() => calculateInvoice(items)).toThrow(RangeError);
    });

    it.each([
      ['negative discount', -1],
      ['discount above 100', 100.01],
      ['NaN discount', NaN],
      ['discount with 3 decimals', 10.005],
    ])('throws RangeError for %s', (_label, discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });

    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});
