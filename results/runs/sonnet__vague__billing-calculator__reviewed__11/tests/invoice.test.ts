import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple totals', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000, discountCents: 0, taxCents: 0, totalCents: 3000,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
  });
  it('rounds tax half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(8);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 15 });
    // 1999 * 15% = 299.85 -> 300; net 1699; tax 169.9 -> 170
    expect(r).toEqual({ subtotalCents: 1999, discountCents: 300, taxCents: 170, totalCents: 1869 });
  });
  it('uses per-line tax rates', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  it('100% discount gives zero total', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 }));
  });
});
