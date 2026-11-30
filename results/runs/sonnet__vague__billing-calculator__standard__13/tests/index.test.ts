import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165,
    });
  });
  it('avoids float errors and rounds half up', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
  });
  it('applies discount before tax, rounding per line', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.99, quantity: 1, taxRatePercent: 10 }, { unitPrice: 0.99, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 50 },
    );
    expect(r).toEqual({ subtotalCents: 198, discountCents: 98, taxCents: 10, totalCents: 110 });
  });
  it('100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 5 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
  it('total is consistent', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([], { discountPercent: 101 }),
      () => calculateInvoice([], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
