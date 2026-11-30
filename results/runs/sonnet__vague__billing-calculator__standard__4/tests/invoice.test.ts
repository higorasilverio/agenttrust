import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });

  it('rounds tax half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
    expect(r.totalCents).toBe(1083);
    const r2 = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r2.taxCents).toBe(2); // each 0.5 -> 1, not 1 for the sum
  });

  it('applies discount per line before tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6); // 2.5 -> 3 per line
    expect(r.totalCents).toBe(4);
    const r2 = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 15 });
    expect(r2).toEqual({ subtotalCents: 1000, discountCents: 150, taxCents: 85, totalCents: 935 });
  });

  it('handles 100% discount and .5 boundary', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
  });

  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
  });
});
