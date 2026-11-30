import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('applies tax per line with half-up rounding', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(202);
  });
  it('applies discount before tax per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('rounds discounted line half up', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(3);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([], { discountPercent: 101 }));
    bad(() => calculateInvoice([], { discountPercent: -1 }));
  });
});
