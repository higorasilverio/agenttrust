import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('rounds tax half up per line', () => {
    // 100c * 8.25% = 8.25c -> 8 ; 10c * 5% = 0.5c -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });
  it('applies discount per line before tax, rounding each', () => {
    // 5c with 10% off = 0.5c -> 1c discount; net 4c; tax 50% = 2c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });
  it('sums rounded lines, not rounded sums', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
  });
  it('full discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 2000, taxCents: 0, totalCents: 0 });
  });
  it('rejects invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: 1.001, quantity: 1 }]);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]);
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: Infinity });
  });
});
