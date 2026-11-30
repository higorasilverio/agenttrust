import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 165,
      totalCents: 2165,
    });
  });

  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
  });

  it('rounds half up per line, then sums', () => {
    // 5 cents * 10% = 0.5 cent -> 1 per line, so 2 for two lines
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });

  it('applies discount before tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 15 })).toEqual({
      subtotalCents: 1000,
      discountCents: 150,
      taxCents: 85,
      totalCents: 935,
    });
  });

  it('uses separate tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1.99, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 2.5, quantity: 2 },
    ]);
    expect(r.taxCents).toBe(10);
    expect(r.totalCents).toBe(199 + 500 + 10);
  });

  it('100% discount gives zero tax and total', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 20 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 2997,
      discountCents: 2997,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: Infinity })).toThrow(RangeError);
  });
});
