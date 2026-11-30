import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 200, totalCents: 2200,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 7 }]).subtotalCents).toBe(13993);
  });
  it('rounds tax half up per line', () => {
    // 10c * 8.25% = 0.825c -> 1c per line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('rounds exactly-half up', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    // 15c, discount 7.5 -> 8, net 7, tax 0.7 -> 1
    expect(r).toEqual({ subtotalCents: 15, discountCents: 8, taxCents: 1, totalCents: 8 });
  });
  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(500);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.discountCents).toBe(2997);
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
    for (const d of [-1, 101, NaN]) {
      expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
    }
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
});
