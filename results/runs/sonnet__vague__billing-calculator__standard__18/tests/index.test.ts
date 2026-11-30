import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 200, totalCents: 2200,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]).subtotalCents).toBe(87);
  });
  it('rounds tax half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax, rounding each line', () => {
    const r = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(8);
    expect(r.taxCents).toBe(1);
    expect(r.totalCents).toBe(15 - 8 + 1);
  });
  it('uses different rates per line', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 100, quantity: 1, taxRatePercent: 8.25 },
        { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
      ],
      { discountPercent: 10 },
    );
    expect(r).toEqual({ subtotalCents: 15000, discountCents: 1500, taxCents: 743, totalCents: 14243 });
  });
  it('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: Infinity })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
