import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for floating point prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 1 }]).subtotalCents).toBe(110);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line then sums', () => {
    // each line: 0.10 * 5% = 0.005 -> 1 cent; two lines -> 2 (not 1)
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([line, line]).taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    // 0.99 * 50% = 0.495 -> net 50 (half up), discount 49; tax 10% of 50 = 5
    const r = calculateInvoice([{ unitPrice: 0.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 99, discountCents: 49, taxCents: 5, totalCents: 55 });
  });
  it('uses per-line tax rates', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 2, taxRatePercent: 10 },
      { unitPrice: 5, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(200);
    expect(r.totalCents).toBe(2700);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 999, discountCents: 999, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: 1.001, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: 1, quantity: 1.5 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }],
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    for (const d of [-1, 100.01, NaN]) {
      expect(() => calculateInvoice([], { discountPercent: d })).toThrow(RangeError);
    }
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
});
