import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact with floating point prices', () => {
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
  });
  it('rounds tax half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    // discount 1.005 -> 101; net 904; tax 8.25% = 74.58 -> 75
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 75, totalCents: 979 });
  });
  it('uses each line tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 2 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(3100);
  });
  it('handles 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: 1.005, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: 1.5 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });
});
