import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for no items', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('sums a simple untaxed, undiscounted line', () => {
    expect(calculateInvoice([{ unitPrice: 3.5, quantity: 2 }])).toEqual({
      subtotalCents: 700,
      discountCents: 0,
      taxCents: 0,
      totalCents: 700,
    });
  });

  it('avoids float error: 0.1 + 0.2 style sums are exact', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('rounds tax half up per line', () => {
    // 10.00 at 8.25% = 0.825 -> 83 cents (half up)
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('rounds half up at exactly .5 cents', () => {
    // 0.50 at 50% = 0.25 exactly; 0.10 at 25% = 0.025 -> 3 cents
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 25 }]).taxCents).toBe(3);
    // 0.01 at 50% = 0.005 -> 1 cent (half up, not banker's rounding to 0)
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
  });

  it('rounds each line before summing, not the total', () => {
    // Each line tax = 0.005 -> 1 cent; two lines = 2 cents (not round(0.01) = 1)
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  it('applies discount before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; tax 10% on 90.00 = 9.00
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  it('rounds discount half up per line', () => {
    // 0.05 with 50% discount = 0.025 -> discount 3 cents, net 2 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('handles fractional quantities exactly', () => {
    // 1.25 * 3 = 3.75 -> 375 cents
    expect(calculateInvoice([{ unitPrice: 1.25, quantity: 3 }]).subtotalCents).toBe(375);
  });

  it('applies different tax rates per line', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 }, // 50
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 }, // 200
      { unitPrice: 1, quantity: 1 }, // 0
    ]);
    expect(invoice.taxCents).toBe(250);
    expect(invoice.subtotalCents).toBe(3100);
    expect(invoice.totalCents).toBe(3350);
  });

  it('accepts discount boundaries 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(500);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    it.each([
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
      ['negative price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['infinite price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -2 }])],
      ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])],
      ['items not an array', () => calculateInvoice(null as unknown as [])],
      ['null item', () => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])],
    ])('%s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
