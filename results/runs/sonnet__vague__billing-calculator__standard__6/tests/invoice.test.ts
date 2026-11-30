import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes exact cents for float-prone prices', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 0.2, quantity: 1 }]);
    expect(r.subtotalCents).toBe(50);
    expect(r.totalCents).toBe(50);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents per line; two lines => 166
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('uses per-line tax rates', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
  });
  it('applies discount per line before tax', () => {
    // 1.05 * 10% = 10.5 cents -> 11; net 94; tax 9.4 -> 9
    const r = calculateInvoice([{ unitPrice: 1.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 105, discountCents: 11, taxCents: 9, totalCents: 103 });
  });
  it('full discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 5 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('rounds half up on exact halves', () => {
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
