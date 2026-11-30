import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12); // 11.5 -> 12
  });
  it('rounds half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }, // 0.5 -> 1
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount before tax, per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 200, taxCents: 149, totalCents: 1949 });
  });
  it('supports different tax rates', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(50);
    expect(r.totalCents).toBe(2050);
  });
  it('full discount', () => {
    expect(
      calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 7 }], { discountPercent: 100 }).totalCents,
    ).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: 1.005, quantity: 1 }],
      [{ unitPrice: 1, quantity: 1.5 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
});
