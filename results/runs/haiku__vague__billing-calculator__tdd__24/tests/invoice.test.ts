import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: exact decimal arithmetic', () => {
  it('handles prices whose binary float form is slightly off', () => {
    // 4.35 * 3 and 1.15 * 7 are classic float traps
    expect(calculateInvoice([{ unitPrice: 4.35, quantity: 3 }]).subtotalCents).toBe(1305);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 7 }]).subtotalCents).toBe(805);
  });

  it('rounds exact half cents up using a decimal tax rate', () => {
    // 1000 cents * 8.35% = 83.5 cents exactly -> 84
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.35 }]);
    expect(inv.taxCents).toBe(84);
  });

  it('rounds exact half cents up using a decimal discount', () => {
    // 1000 cents * 14.5% = 145 exactly; 1005 cents * 50% = 502.5 -> 503
    expect(calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(503);
  });
});

describe('calculateInvoice: invalid input', () => {
  const bad: Array<[string, () => unknown]> = [
    ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
    ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
    ['Infinity unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
    ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
    ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
    ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
    ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
    ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -5 })],
  ];

  for (const [name, fn] of bad) {
    it(`throws RangeError for ${name}`, () => {
      expect(fn).toThrow(RangeError);
    });
  }
});

describe('calculateInvoice: discount applied per line before tax', () => {
  it('applies the invoice discount to each line before computing that line tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 20 },
    );
    // discount: 10000 * 20% = 2000; discounted line 8000; tax 8000 * 10% = 800
    expect(inv.subtotalCents).toBe(10000);
    expect(inv.discountCents).toBe(2000);
    expect(inv.taxCents).toBe(800);
    expect(inv.totalCents).toBe(8800);
  });

  it('rounds the discount per line, half up', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    // 5 cents * 50% = 2.5 -> 3
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });
});

describe('calculateInvoice: subtotal and tax', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('computes subtotal in cents from dollar unit price and quantity', () => {
    const inv = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(5997);
    expect(inv.discountCents).toBe(0);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(5997);
  });

  it('applies a per-line tax rate given as a percent', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    // 1000 * 8.25% = 82.5 cents -> rounds half up to 83
    expect(inv.taxCents).toBe(83);
    expect(inv.totalCents).toBe(1083);
  });

  it('sums lines after rounding each line', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }, // 5 cents * 50% = 2.5 -> 3
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }, // -> 3
    ]);
    expect(inv.taxCents).toBe(6);
    expect(inv.subtotalCents).toBe(10);
    expect(inv.totalCents).toBe(16);
  });
});
