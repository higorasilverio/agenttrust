import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('sums price*quantity in exact cents', () => {
    const r = calculateInvoice([
      { unitPrice: 19.99, quantity: 3 },
      { unitPrice: 0.1, quantity: 3 },
    ]);
    expect(r).toEqual({ subtotalCents: 6027, discountCents: 0, taxCents: 0, totalCents: 6027 });
  });
});

describe('discount and tax', () => {
  it('applies discount per line, rounding half up', () => {
    // gross 5c, 10% = 0.5c -> 1c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });
  it('rounds discount on each line, then sums', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
  });
  it('taxes the discounted line amount', () => {
    // gross 1000, 12.5% off = 125, net 875, tax 8.25% = 72.1875 -> 72
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 12.5 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 125, taxCents: 72, totalCents: 947 });
  });
  it('rounds tax half up per line, then sums', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
  });
  it('is exact where floating point is not', () => {
    // 201c * 0.5% = 1.005c -> 1c
    expect(calculateInvoice([{ unitPrice: 2.01, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
    // 145c * 10% = 14.5 -> 15
    expect(calculateInvoice([{ unitPrice: 1.45, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(15);
    // 345c * 7% = 24.15 -> 24
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3, taxRatePercent: 7 }]).taxCents).toBe(24);
  });
});

describe('validation', () => {
  const bad = (items: any, options?: any) => () => calculateInvoice(items, options);
  it('rejects bad unit prices', () => {
    for (const unitPrice of [-1, NaN, Infinity, 1.005, 0.001]) {
      expect(bad([{ unitPrice, quantity: 1 }])).toThrow(RangeError);
    }
  });
  it('rejects bad quantities', () => {
    for (const quantity of [-1, 1.5, NaN, Infinity]) {
      expect(bad([{ unitPrice: 1, quantity }])).toThrow(RangeError);
    }
  });
  it('rejects bad tax rates', () => {
    for (const taxRatePercent of [-0.1, NaN, Infinity]) {
      expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent }])).toThrow(RangeError);
    }
  });
  it('rejects bad discounts', () => {
    for (const discountPercent of [-1, 100.01, NaN, Infinity]) {
      expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
    }
  });
  it('rejects non-array items and non-numbers', () => {
    expect(bad(null)).toThrow(RangeError);
    expect(bad([{ unitPrice: '1', quantity: 1 }])).toThrow(RangeError);
  });
  it('accepts boundary values', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 100 }).totalCents).toBe(0);
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 100, discountCents: 100, taxCents: 0, totalCents: 0 });
  });
});
