import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('validation', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, () => unknown][] = [
    ['negative price', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
    ['NaN price', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
    ['Infinity price', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
    ['3 decimal price', () => calculateInvoice([{ ...ok, unitPrice: 1.001 }])],
    ['negative quantity', () => calculateInvoice([{ ...ok, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ ...ok, quantity: NaN }])],
    ['negative tax', () => calculateInvoice([{ ...ok, taxRatePercent: -1 }])],
    ['NaN tax', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
    ['discount < 0', () => calculateInvoice([ok], { discountPercent: -0.01 })],
    ['discount > 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
    ['NaN discount', () => calculateInvoice([ok], { discountPercent: NaN })],
    ['unsafe total', () => calculateInvoice([{ unitPrice: 1e13, quantity: 1e6 }])],
    ['items not an array', () => calculateInvoice(null as never)],
  ];
  for (const [name, fn] of bad) {
    it('throws RangeError for ' + name, () => {
      expect(fn).toThrow(RangeError);
    });
  }
  it('accepts valid boundary values', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});
