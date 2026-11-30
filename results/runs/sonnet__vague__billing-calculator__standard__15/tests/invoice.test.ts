import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('is exact for float-prone prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 1 }]).subtotalCents).toBe(110);
  });

  it('applies tax with half-up rounding per line', () => {
    // 1.00 * 8.25% = 8.25c -> 8 ; 0.10 * 5% = 0.5c -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });

  it('rounds each line, not the sum', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  it('applies discount before tax, per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });

  it('rounds discount half up per line', () => {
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

  it('handles 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('rounds exact halves up where float math would not', () => {
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(2);
    expect(calculateInvoice([{ unitPrice: 1.45, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(15);
  });

  it('throws RangeError on invalid input', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    const ok = { unitPrice: 1, quantity: 1 };
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([ok], { discountPercent: NaN })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
