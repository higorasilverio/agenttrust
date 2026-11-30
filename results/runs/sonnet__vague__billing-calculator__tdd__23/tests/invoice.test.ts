import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums price*quantity exactly in cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }])).toEqual({
      subtotalCents: 4028,
      discountCents: 0,
      taxCents: 0,
      totalCents: 4028,
    });
  });
  it('empty list is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount', () => {
  it('applies discount per line, rounding half up', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10, discountCents: 6, taxCents: 0, totalCents: 4 });
  });
  it('10.05 at 10% off', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(101);
    expect(r.totalCents).toBe(904);
  });
  it('100% discount zeroes everything', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});

describe('tax', () => {
  it('taxes the discounted line with its own rate, rounding half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 75, totalCents: 979 });
  });
  it('rounds each line separately', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
  });
  it('uses different rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('is not hit by float error', () => {
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(51);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(3);
    expect(calculateInvoice([{ unitPrice: 8.35, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(84);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(12);
  });
});
