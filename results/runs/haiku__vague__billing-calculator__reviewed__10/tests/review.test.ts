import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: basic totals', () => {
  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('converts dollars to exact cents (0.1 + 0.2 style float trap)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  it('multiplies unit price by quantity', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 4 }]);
    expect(r.subtotalCents).toBe(7996);
  });

  it('defaults tax and discount to zero when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2 }]);
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 0, totalCents: 1000 });
  });
});

describe('calculateInvoice: rounding', () => {
  it('rounds tax half up: 1.15 at 10% is 0.115 -> 12 cents', () => {
    const r = calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]);
    expect(r.taxCents).toBe(12);
    expect(r.totalCents).toBe(127);
  });

  it('rounds the discount half up: 0.05 with 50% off gives 2.5 cents -> 3', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds the gross line half up: 0.05 x 0.5 = 2.5 cents -> 3', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 0.5 }]);
    expect(r.subtotalCents).toBe(3);
  });

  it('rounds each line before summing (not the total once)', () => {
    // Each line: 10 cents at 25% = 2.5 cents -> 3 cents per line; sum = 6.
    // Rounding the combined 20 cents at 25% would give 5.
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 25 },
    ]);
    expect(r.taxCents).toBe(6);
  });

  it('supports fractional tax rates with two decimals (8.25%)', () => {
    // 100.00 at 8.25% = 8.25 -> 825 cents exactly.
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(825);
  });
});

describe('calculateInvoice: discount and tax ordering', () => {
  it('applies discount before tax on each line', () => {
    // 100.00, 10% off -> 90.00, then 10% tax -> 9.00. Total 99.00.
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('gives each line its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(r.taxCents).toBe(50 + 200);
    expect(r.subtotalCents).toBe(2000);
  });

  it('total equals subtotal minus discount plus tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 9.99, quantity: 3, taxRatePercent: 7 },
        { unitPrice: 0.5, quantity: 7, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('a 100% discount yields zero total', () => {
    const r = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(r.totalCents).toBe(0);
  });

  it('accepts a discount of 0 and of 100 as boundaries', () => {
    expect(() => calculateInvoice([], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([], { discountPercent: 100 })).not.toThrow();
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('rejects a negative discount', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects an infinite discount', () => {
    expect(() => calculateInvoice([], { discountPercent: Infinity })).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a non-finite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
  });

  it('rejects a non-finite quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('rejects a non-array items argument', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
  });

  it('rejects a null item in the list', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(
      RangeError,
    );
  });

  it('rejects a missing unit price', () => {
    expect(() => calculateInvoice([{ quantity: 1 } as unknown as { unitPrice: number; quantity: number }])).toThrow(
      RangeError,
    );
  });

  it('rejects null options with a RangeError, not a TypeError', () => {
    expect(() => calculateInvoice([], null as unknown as { discountPercent?: number })).toThrow(
      RangeError,
    );
  });
});
