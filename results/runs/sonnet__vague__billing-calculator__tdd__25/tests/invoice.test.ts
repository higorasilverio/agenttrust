import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('tax', () => {
  it('rounds half up per line', () => {
    // 10.00 * 8.25% = 82.5c -> 83
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line separately, then adds', () => {
    // each line 0.05 * 10% = 0.5c -> 1 (aggregate 1.5c would give 2)
    const line = { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 };
    expect(calculateInvoice([line, line, line]).taxCents).toBe(3);
  });
  it('uses each line own rate; default 0', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 2, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(100 + 0 + 100);
  });
  it('is exact where floats fail', () => {
    expect(calculateInvoice([{ unitPrice: 5.35, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(268);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(15);
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(8);
  });
});

describe('discount', () => {
  it('applies to each line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
  it('rounds discounted line half up, per line', () => {
    // 5c at 50% -> 2.5 -> 3 discounted, discount 2
    const line = { unitPrice: 0.05, quantity: 1 };
    const r = calculateInvoice([line, line, line], { discountPercent: 50 });
    expect(r.subtotalCents).toBe(15);
    expect(r.discountCents).toBe(6);
    expect(r.totalCents).toBe(9);
  });
  it('taxes the discounted line', () => {
    // 597c, 15% off -> 507.45 -> 507; tax 8.25% = 41.83 -> 42
    const r = calculateInvoice([{ unitPrice: 1.99, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 15 });
    expect(r).toEqual({ subtotalCents: 597, discountCents: 90, taxCents: 42, totalCents: 549 });
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.taxCents).toBe(0);
  });
});

describe('subtotal', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('sums exact cents despite float prices', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30 + 5997);
    expect(r.totalCents).toBe(6027);
  });
  it('handles 1.15 * 100 float trap', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
});
