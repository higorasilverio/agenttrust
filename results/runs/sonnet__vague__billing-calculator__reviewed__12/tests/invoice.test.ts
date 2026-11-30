import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('rounds tax half up per line', () => {
    // 0.10 * 5% = 0.005 dollars -> 0.5 cent -> 1 cent per line
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    // 10.05 with 10% off: discount 100.5 -> 101, net 904, tax 8.25% = 74.58 -> 75
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 75, totalCents: 979 });
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 2 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(3100);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
      () => calculateInvoice(null as any),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
