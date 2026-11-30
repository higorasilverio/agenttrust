import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('calculateInvoice', () => {
  it('returns all zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal, discount, tax and total for one line', () => {
    // 19.99 × 3 = 5997; 10% discount = 599.7 → 600; tax 8.25% of 5397 = 445.2525 → 445
    expect(
      calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 5997,
      discountCents: 600,
      taxCents: 445,
      totalCents: 5842,
    });
  });

  it('defaults discount and tax to 0', () => {
    expect(calculateInvoice([{ unitPrice: 2.5, quantity: 4 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 1000,
    });
  });

  it('rounds exactly half up to the cent (22.5 → 23)', () => {
    // 0.45 × 1 = 45 cents; 50% discount = 22.5 → 23
    const result = calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(23);
    expect(result.totalCents).toBe(22);
  });

  it('rounds below half down (22.4 → 22)', () => {
    // 1.79 × 1 = 179 cents; 12.5% discount = 22.375 → 22
    const result = calculateInvoice([{ unitPrice: 1.79, quantity: 1 }], { discountPercent: 12.5 });
    expect(result.discountCents).toBe(22);
  });

  it('rounds tax half up (0.5 cent → 1 cent)', () => {
    // 0.01 × 1 = 1 cent; 50% tax = 0.5 → 1
    const result = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]);
    expect(result.taxCents).toBe(1);
  });

  it('rounds tax below half down (0.4999 → 0)', () => {
    const result = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 49.99 }]);
    expect(result.taxCents).toBe(0);
  });

  it('avoids floating point drift (1.15 × 100 = 115 cents exactly)', () => {
    const result = calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]);
    expect(result.subtotalCents).toBe(11500);
    expect(Number.isInteger(result.totalCents)).toBe(true);
  });

  it('applies tax to the discounted amount', () => {
    // 10.00 × 1 = 1000; 50% discount = 500; tax 10% of 500 = 50
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 50,
    });
    expect(result).toEqual({
      subtotalCents: 1000,
      discountCents: 500,
      taxCents: 50,
      totalCents: 550,
    });
  });

  it('rounds per line, and sums line values without re-rounding', () => {
    // Each line: 0.01 × 1 with 50% tax → tax 1 cent each (0.5 rounds up)
    const items: LineItem[] = [
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ];
    const result = calculateInvoice(items);
    expect(result.taxCents).toBe(3);
    expect(result.subtotalCents).toBe(3);
    expect(result.totalCents).toBe(6);
  });

  it('total = subtotal − discount + tax', () => {
    const items: LineItem[] = [
      { unitPrice: 9.99, quantity: 7, taxRatePercent: 6.5 },
      { unitPrice: 0.33, quantity: 11, taxRatePercent: 20 },
    ];
    const r = calculateInvoice(items, { discountPercent: 15.25 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('accepts 0% and 100% discounts', () => {
    const items: LineItem[] = [{ unitPrice: 5, quantity: 2 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice(items, { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('does not mutate the input', () => {
    const items: LineItem[] = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 5 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });

  describe('validation', () => {
    it.each([
      ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }], {}],
      ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }], {}],
      ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }], {}],
      ['zero quantity', [{ unitPrice: 1, quantity: 0 }], {}],
      ['negative quantity', [{ unitPrice: 1, quantity: -2 }], {}],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }], {}],
      ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
      ['infinite taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }], {}],
      ['negative discountPercent', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -0.01 }],
      ['discountPercent above 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }],
      ['NaN discountPercent', [{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
      ['infinite discountPercent', [], { discountPercent: Infinity }],
    ])('throws RangeError for %s', (_name, items, options) => {
      expect(() => calculateInvoice(items as LineItem[], options)).toThrow(RangeError);
    });
  });
});
