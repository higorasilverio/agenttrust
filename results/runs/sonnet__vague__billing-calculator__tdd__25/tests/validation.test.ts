import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);

describe('validation', () => {
  it('rejects invalid prices', () => {
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: '1', quantity: 1 }])).toThrow(RangeError);
  });
  it('rejects invalid quantities', () => {
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });
  it('rejects invalid tax rates', () => {
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
  });
  it('rejects invalid discounts', () => {
    expect(bad([], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(bad([], { discountPercent: NaN })).toThrow(RangeError);
  });
  it('rejects non-array items and bad line objects', () => {
    expect(bad(null)).toThrow(RangeError);
    expect(bad([null])).toThrow(RangeError);
  });
  it('accepts boundaries', () => {
    expect(bad([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});
