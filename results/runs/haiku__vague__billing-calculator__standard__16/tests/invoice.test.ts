import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('avoids floating-point drift in subtotals (0.10 * 3)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  it('rounds tax half up on a line (8.25% of 10.00 = 82.5 -> 83)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });

  it('rounds exact half cents up (0.5% of 1.00 = 0.5 -> 1)', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]);
    expect(r.taxCents).toBe(1);
  });

  it('rounds per line, not on the invoice total', () => {
    // Each line: 0.05 * 10% = 0.5 cents -> 1 cent; two lines -> 2 cents.
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  it('applies the discount to each line before tax', () => {
    // 9.99 with 10% off: discount 99.9 -> 100, discounted 899, tax 20% -> 179.8 -> 180.
    const r = calculateInvoice(
      [{ unitPrice: 9.99, quantity: 1, taxRatePercent: 20 }],
      { discountPercent: 10 },
    );
    expect(r.subtotalCents).toBe(999);
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(180);
    expect(r.totalCents).toBe(999 - 100 + 180);
  });

  it('uses different tax rates per line', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(2100);
  });

  it('defaults tax and discount to zero', () => {
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 900, discountCents: 0, taxCents: 0, totalCents: 900 });
  });

  it('accepts a 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, () => unknown][] = [
      ['items not an array', () => calculateInvoice(null as unknown as never[])],
      ['null item', () => calculateInvoice([null as never])],
      ['negative price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 100.01 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -0.5 })],
      ['NaN discount', () => calculateInvoice([], { discountPercent: NaN })],
    ];

    for (const [name, fn] of bad) {
      it(name, () => {
        expect(fn).toThrow(RangeError);
      });
    }
  });
});
