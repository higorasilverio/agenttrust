import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for float-problem prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds tax half up per line', () => {
    // 0.10 * 5% = 0.5 cent -> 1 cent, twice
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    // 1005c, 10% = 100.5 -> 101; net 904; tax 8.25% = 74.58 -> 75
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 75, totalCents: 979 });
  });
  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 2, taxRatePercent: 10 },
      { unitPrice: 5, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(200);
    expect(r.totalCents).toBe(2700);
  });
  it('allows 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ ...ok, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: NaN })).toThrow(RangeError);
  });
});
