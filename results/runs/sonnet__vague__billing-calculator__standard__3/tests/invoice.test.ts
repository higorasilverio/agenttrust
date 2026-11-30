import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 ; 1.00 * 0.5% = 0.005 -> 1
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
    ]);
    expect(r.taxCents).toBe(84);
    expect(r.totalCents).toBe(1100 + 84);
  });
  it('applies discount per line before tax', () => {
    // 1005 * 10% = 100.5 -> 101, net 904, tax 10% = 90.4 -> 90
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 90, totalCents: 994 });
  });
  it('uses separate tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 5, quantity: 2, taxRatePercent: 10 },
      { unitPrice: 5, quantity: 2 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
