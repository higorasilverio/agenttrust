import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const ok = { unitPrice: 1, quantity: 1 };

describe('validation', () => {
  const badItems: [string, object][] = [
    ['negative price', { ...ok, unitPrice: -1 }],
    ['NaN price', { ...ok, unitPrice: NaN }],
    ['Infinity price', { ...ok, unitPrice: Infinity }],
    ['3 decimal price', { ...ok, unitPrice: 1.005 }],
    ['negative quantity', { ...ok, quantity: -1 }],
    ['fractional quantity', { ...ok, quantity: 1.5 }],
    ['NaN quantity', { ...ok, quantity: NaN }],
    ['negative tax', { ...ok, taxRatePercent: -1 }],
    ['NaN tax', { ...ok, taxRatePercent: NaN }],
    ['tax with 3 decimals', { ...ok, taxRatePercent: 8.255 }],
  ];
  for (const [name, item] of badItems) {
    it('rejects ' + name, () => {
      expect(() => calculateInvoice([item as any])).toThrow(RangeError);
    });
  }
  for (const d of [-1, 100.01, NaN, Infinity]) {
    it('rejects discount ' + d, () => {
      expect(() => calculateInvoice([ok], { discountPercent: d })).toThrow(RangeError);
    });
  }
  it('rejects non-array items', () => {
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
  });
  it('accepts boundaries and common prices', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  });
});
