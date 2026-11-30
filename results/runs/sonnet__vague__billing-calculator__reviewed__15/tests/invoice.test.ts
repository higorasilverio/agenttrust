import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes without discount or tax', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997,
    });
  });
  it('is exact for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 82.5 cents -> 83 per line
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(25);
  });
  it('rounds discount half up per line', () => {
    // 0.05 * 10% = 0.5 cents -> 1
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(4);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
      () => calculateInvoice([], { discountPercent: 101 }),
      () => calculateInvoice([], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
