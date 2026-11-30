import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const bad = (fn: () => unknown) => expect(fn).toThrow(RangeError);

describe('validation', () => {
  it('rejects bad prices', () => {
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
  });
  it('rejects bad quantities', () => {
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }]));
  });
  it('rejects bad tax rates', () => {
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]));
  });
  it('rejects bad discounts', () => {
    bad(() => calculateInvoice([], { discountPercent: -0.1 }));
    bad(() => calculateInvoice([], { discountPercent: 100.1 }));
    bad(() => calculateInvoice([], { discountPercent: NaN }));
  });
  it('rejects non-array items', () => {
    bad(() => calculateInvoice(null as never));
  });
  it('accepts zero quantity and zero price', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 5 }]).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
});
