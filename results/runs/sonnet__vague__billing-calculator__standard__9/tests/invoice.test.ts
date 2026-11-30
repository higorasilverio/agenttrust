import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('handles float-prone prices exactly', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('applies tax per line with half-up rounding', () => {
    // 100c * 8.25% = 8.25 -> 8 ; 10c * 5% = 0.5 -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });

  it('rounds exact .5 ties up', () => {
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
  });

  it('applies discount per line before tax', () => {
    // 1005c; 10% = 100.5 -> 101; discounted 904; tax 10% = 90.4 -> 90
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 90, totalCents: 994 });
  });

  it('rounds each line separately, not the sum', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2); // 0.5 -> 1 each
  });

  it('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('throws RangeError on invalid input', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
