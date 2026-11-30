import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums lines in exact cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('tax', () => {
  it('rounds half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line separately, then adds', () => {
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }; // 0.5c each -> 1c
    expect(calculateInvoice([line, line, line]).taxCents).toBe(3);
  });
  it('uses each line own rate', () => {
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(1000);
  });
});

describe('discount', () => {
  it('applies before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 20,
    });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
  it('rounds the discounted line half up', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 }); // 4.5 -> 5
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(5);
  });
  it('rounds per line', () => {
    const line = { unitPrice: 0.05, quantity: 1 };
    const r = calculateInvoice([line, line], { discountPercent: 30 }); // 3.5 -> 4 each
    expect(r.totalCents).toBe(8);
    expect(r.discountCents).toBe(2);
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], {
      discountPercent: 100,
    });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
});
