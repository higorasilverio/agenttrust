import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]).subtotalCents).toBe(1999);
  });
  it('rounds tax half up per line', () => {
    // 10c * 5% = 0.5c -> 1c on each line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('rounds exact half cases', () => {
    // 200c * 8.25% = 16.5c -> 17
    expect(calculateInvoice([{ unitPrice: 2, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(17);
  });
  it('applies discount per line before tax', () => {
    // 1999: discount 199.9 -> 200; net 1799; tax 179.9 -> 180
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1999, discountCents: 200, taxCents: 180, totalCents: 1979 });
  });
  it('rounds discount per line', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(1500);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: Infinity })).toThrow(RangeError);
  });
});
