import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes basic line', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000,
    });
  });
  it('is exact for floating-point traps', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
    expect(calculateInvoice([{ unitPrice: 1.005 * 0 + 1.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(9);
  });
  it('rounds tax half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
    const r = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax with rounding', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 10 },
    );
    // each: 5c -> 4.5 -> 5c net, discount 0, tax 0.5 -> 1
    expect(r).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 2, totalCents: 12 });
  });
  it('full discount', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 3998, discountCents: 3998, taxCents: 0, totalCents: 0 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 15 });
    // 5997 -> 5097.45 -> 5097; tax 420.5025 -> 421
    expect(r).toEqual({ subtotalCents: 5997, discountCents: 900, taxCents: 421, totalCents: 5518 });
  });
  it('supports fractional quantity', () => {
    expect(calculateInvoice([{ unitPrice: 3.33, quantity: 1.5 }]).subtotalCents).toBe(500);
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: 1.005, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: 1, quantity: -2 }],
      [{ unitPrice: 1, quantity: Infinity }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      [{ unitPrice: '1', quantity: 1 }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
});
