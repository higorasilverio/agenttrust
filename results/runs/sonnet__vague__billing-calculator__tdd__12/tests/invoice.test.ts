import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums price*quantity in exact cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('handles empty list', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount and tax', () => {
  it('applies discount rounding half up', () => {
    // 1005 * 50% = 502.5 -> 503
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(503);
    expect(r.totalCents).toBe(502);
  });
  it('rounds discount on each line separately', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.01, quantity: 1 },
        { unitPrice: 0.01, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(0);
  });
  it('taxes the discounted line', () => {
    // 1000 - 100 = 900; 8.25% of 900 = 74.25 -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], {
      discountPercent: 10,
    });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 74, totalCents: 974 });
  });
  it('uses each line own rate and rounds tax per line', () => {
    // 5 * 10% = 0.5 -> 1 ; 5 * 10% = 0.5 -> 1 (sum 2, not round(1) = 1)
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('avoids float error on exact halves', () => {
    expect(calculateInvoice([{ unitPrice: 2, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(17);
    expect(calculateInvoice([{ unitPrice: 0.3, quantity: 1, taxRatePercent: 15 }]).taxCents).toBe(5);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(12);
  });
});

describe('validation', () => {
  const bad = (item: object, opts: object = {}) => () => calculateInvoice([item as never], opts);
  it('rejects bad prices', () => {
    expect(bad({ unitPrice: -1, quantity: 1 })).toThrow(RangeError);
    expect(bad({ unitPrice: NaN, quantity: 1 })).toThrow(RangeError);
    expect(bad({ unitPrice: Infinity, quantity: 1 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1.005, quantity: 1 })).toThrow(RangeError);
  });
  it('rejects bad quantities', () => {
    expect(bad({ unitPrice: 1, quantity: -1 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1, quantity: 1.5 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1, quantity: NaN })).toThrow(RangeError);
  });
  it('rejects bad tax rates', () => {
    expect(bad({ unitPrice: 1, quantity: 1, taxRatePercent: -1 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1, quantity: 1, taxRatePercent: NaN })).toThrow(RangeError);
  });
  it('rejects bad discounts', () => {
    expect(bad({ unitPrice: 1, quantity: 1 }, { discountPercent: -1 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1, quantity: 1 }, { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad({ unitPrice: 1, quantity: 1 }, { discountPercent: NaN })).toThrow(RangeError);
  });
  it('accepts boundaries', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 0 }]).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});
