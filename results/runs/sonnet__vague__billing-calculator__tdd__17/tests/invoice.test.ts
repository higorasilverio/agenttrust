import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes subtotal in exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30 + 5997);
    expect(r.totalCents).toBe(6027);
  });
  it('applies tax per line, rounding half up per line', () => {
    // 10.06 * 8.25% = 0.82995 -> 83 ; 0.10 * 5% = 0.005 -> 1 (half up)
    const r = calculateInvoice([
      { unitPrice: 10.06, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(83 + 1);
    expect(r.totalCents).toBe(1006 + 10 + 84);
  });
  it('applies discount to each line before tax, rounding each line', () => {
    // 1005 * 10% = 100.5 -> 101 discount; net 904; tax 10% = 90.4 -> 90
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(101);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(1005 - 101 + 90);
  });
  it('rounds per line, not on the sum', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
  });
  it('handles floating point edge cases exactly', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(15);
  });
});

describe('validation', () => {
  const bad: [string, any, any?][] = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['3-decimal price', [{ unitPrice: 1.001, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['discount > 100', [], { discountPercent: 101 }],
    ['discount < 0', [], { discountPercent: -1 }],
    ['NaN discount', [], { discountPercent: NaN }],
    ['non-array items', null],
  ];
  for (const [name, items, opts] of bad) {
    it(`throws RangeError for ${name}`, () => {
      expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
    });
  }
  it('accepts boundary discounts and zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }], { discountPercent: 0 }).totalCents).toBe(0);
  });
});
