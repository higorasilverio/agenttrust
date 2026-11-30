import { describe, expect, it } from 'vitest';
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

  it('computes subtotal and tax for a single taxed line', () => {
    // 3 x $10.00 = 3000 cents; 8.25% of 3000 = 247.5 -> 248 (half up)
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 248,
      totalCents: 3248,
    });
  });

  it('applies the discount before tax', () => {
    // gross 10000; 10% discount = 1000; net 9000; 10% tax = 900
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

  it('rounds tax per line, then adds the lines', () => {
    // Each line: 10 cents * 5% = 0.5 cent -> 1 cent. Two lines -> 2 cents.
    // (Rounding the aggregate 20 cents * 5% = 1 cent would give a different answer.)
    expect(
      calculateInvoice([
        { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      ]),
    ).toEqual({
      subtotalCents: 20,
      discountCents: 0,
      taxCents: 2,
      totalCents: 22,
    });
  });

  it('rounds exact half cents up on the discount', () => {
    // gross 5 cents; 50% discount = 2.5 -> 3 cents; net 2 cents; no tax
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('rounds a half cent up on tax', () => {
    // 1 cent * 50% = 0.5 -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
  });

  it('is exact where binary floating point is not', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point; here it must be exactly 30 cents
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('rounds tax on a non-trivial amount', () => {
    // 1999 cents * 8.25% = 164.9175 -> 165
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(165);
  });

  it('uses defaults for missing tax, discount and options', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 2 }])).toEqual({
      subtotalCents: 900,
      discountCents: 0,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('allows a 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    const valid = { unitPrice: 1, quantity: 1 };

    it.each([
      ['items not an array', () => calculateInvoice(null as unknown as never[])],
      ['negative unit price', () => calculateInvoice([{ ...valid, unitPrice: -1 }])],
      ['NaN unit price', () => calculateInvoice([{ ...valid, unitPrice: NaN }])],
      ['Infinity unit price', () => calculateInvoice([{ ...valid, unitPrice: Infinity }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ ...valid, unitPrice: 1.005 }])],
      ['fractional quantity', () => calculateInvoice([{ ...valid, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ ...valid, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ ...valid, taxRatePercent: -5 }])],
      ['NaN tax rate', () => calculateInvoice([{ ...valid, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([valid], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([valid], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([valid], { discountPercent: NaN })],
    ])('%s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
