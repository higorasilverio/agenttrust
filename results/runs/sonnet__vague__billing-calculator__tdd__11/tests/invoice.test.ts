import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes subtotal in exact cents (0.1+0.2 style prices)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 1 }, { unitPrice: 0.2, quantity: 1 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });
  it('handles float-unfriendly prices like 19.99 * 3', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
  it('applies discount per line, rounding half up', () => {
    // 1.05 * 50% = 52.5 -> 53 cents discount
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(53);
    expect(r.totalCents).toBe(52);
  });
  it('rounds discount per line, not on the sum', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6); // 3 + 3, not 5
  });
  it('taxes the discounted line with its own rate, rounding half up per line', () => {
    // 10.00, 10% off => 900; tax 8.25% => 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds tax per line and sums', () => {
    // each: 0.10 * 5% = 0.5 -> 1 cent; two lines -> 2 (not 1)
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 2 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(3100);
  });
  it('is exact for float-borderline half cases', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
    // 2.01 * 7.5% = 15.075 -> 15
    expect(calculateInvoice([{ unitPrice: 2.01, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(15);
    // 0.29 * 50% = 14.5 -> 15
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(15);
  });
  it('allows 100% discount and zero quantity', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 }).totalCents,
    ).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: Infinity, quantity: 1 }],
      [{ unitPrice: 1.234, quantity: 1 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: 1.5 }],
      [{ unitPrice: 1, quantity: NaN }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    for (const d of [-1, 101, NaN, Infinity]) {
      expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
    }
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
});
