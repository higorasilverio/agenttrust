import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums exact cents', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }, { unitPrice: 19.99, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty list is zero', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount and tax', () => {
  it('rounds discount per line half up', () => {
    // 1.05 * 50% = 52.5 -> 53 per line, two lines
    const r = calculateInvoice(
      [{ unitPrice: 1.05, quantity: 1 }, { unitPrice: 1.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    expect(r.subtotalCents).toBe(210);
    expect(r.discountCents).toBe(106);
    expect(r.totalCents).toBe(104);
  });
  it('taxes each line with its own rate, rounded per line', () => {
    // 100 * 8.25% = 8.25 -> 8 ; 10 * 5% = 0.5 -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });
  it('applies discount before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
  it('avoids float error on half cents', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(4);
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(51);
  });
});

describe('validation', () => {
  const bad: [string, any, any?][] = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['infinite tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['discount < 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['discount NaN', [], { discountPercent: NaN }],
    ['items not array', null],
  ];
  for (const [name, items, opts] of bad) {
    it('throws RangeError: ' + name, () => {
      expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
    });
  }
  it('accepts boundary discounts', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(100);
  });
});
