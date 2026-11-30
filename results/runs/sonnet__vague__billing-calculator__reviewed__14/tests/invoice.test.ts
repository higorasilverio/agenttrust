import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('basic with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 165, totalCents: 2165,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });
  it('rounds half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 91, totalCents: 996 });
  });
  it('different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 2, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(5);
    expect(r.totalCents).toBe(305);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 999, discountCents: 999, taxCents: 0, totalCents: 0 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('throws RangeError on invalid input', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: Infinity }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }));
    bad(() => calculateInvoice(null as any));
  });
});
