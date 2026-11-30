import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('totals', () => {
  it('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('sums lines in exact cents (0.10 * 3)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }]);
    expect(r.subtotalCents).toBe(30 + 3998);
    expect(r.totalCents).toBe(4028);
  });
});

describe('discount', () => {
  it('applies per line, rounding half up', () => {
    // 0.05 * 10% = 0.5c -> 1c per line, two lines -> 2c
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }, { unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });
  it('100% discount zeroes the total', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('tax', () => {
  it('uses each line rate on the discounted line, rounding half up per line', () => {
    // 10.00 less 10% = 9.00; 8.25% -> 74.25c -> 74
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(74);
    expect(r.totalCents).toBe(974);
  });
  it('rounds half up per line, not on the sum', () => {
    // 0.10 * 5% = 0.5c -> 1c each
    const l = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([l, l, l]).taxCents).toBe(3);
  });
  it('is not hit by float error', () => {
    // 1.15 * 10% = 11.5c -> 12
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
    // 0.29 * 50% = 14.5c -> 15
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(15);
  });
});

describe('validation', () => {
  const bad: [string, any, any?][] = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['3 decimal price', [{ unitPrice: 1.001, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['Infinity quantity', [{ unitPrice: 1, quantity: Infinity }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['discount > 100', [], { discountPercent: 101 }],
    ['discount < 0', [], { discountPercent: -1 }],
    ['NaN discount', [], { discountPercent: NaN }],
    ['non-array items', null],
  ];
  for (const [name, items, opts] of bad) {
    it(`throws RangeError: ${name}`, () => {
      expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
    });
  }
});
