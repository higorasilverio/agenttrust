import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for floating-point-troublesome prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]).subtotalCents).toBe(2900);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents per line; two lines -> 166
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('applies discount per line before tax, with per-line rates', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.99, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 5, quantity: 2 },
      ],
      { discountPercent: 15 },
    );
    // line1: 99 -> 84.15 -> 84, tax 8.4 -> 8 ; line2: 1000 -> 850
    expect(r.subtotalCents).toBe(1099);
    expect(r.discountCents).toBe(1099 - 934);
    expect(r.taxCents).toBe(8);
    expect(r.totalCents).toBe(942);
  });
  it('rounds half up on discount', () => {
    // 5 cents * 90% = 4.5 -> 5
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.totalCents).toBe(5);
    expect(r.discountCents).toBe(0);
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 5 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2997, discountCents: 2997, taxCents: 0, totalCents: 0 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 7.77 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: 1.005, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: Infinity }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });
});
