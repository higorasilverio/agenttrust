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

  it('computes an exact subtotal without tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('avoids floating point drift (0.1 * 3 is exactly 30 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('rounds tax half up on a line (0.10 at 5% is 0.5 cents -> 1 cent)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(11);
  });

  it('rounds tax down when below half a cent (1.2375 cents -> 1 cent)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(1);
  });

  it('rounds each line before adding lines together', () => {
    // Each line's tax is 0.5 cents and rounds up to 1; summing first would give 1.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  it('rounds each line discount half up (0.10 at 5% off -> 1 cent off)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 1 }], { discountPercent: 5 });
    expect(invoice).toEqual({
      subtotalCents: 10,
      discountCents: 1,
      taxCents: 0,
      totalCents: 9,
    });
  });

  it('applies the discount before tax', () => {
    // 100.00 less 10% = 90.00; 8.25% tax on 90.00 = 7.425 -> 7.43 (half up).
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('supports fractional discount percentages exactly (12.5% of 1.00 -> 13 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 12.5 });
    expect(invoice.discountCents).toBe(13);
    expect(invoice.totalCents).toBe(87);
  });

  it('applies each line its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 2 },
      { unitPrice: 5, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice).toEqual({
      subtotalCents: 2500,
      discountCents: 0,
      taxCents: 50,
      totalCents: 2550,
    });
  });

  it('a 100% discount yields a zero total', () => {
    const invoice = calculateInvoice([{ unitPrice: 42.5, quantity: 2, taxRatePercent: 7 }], {
      discountPercent: 100,
    });
    expect(invoice.totalCents).toBe(0);
  });

  describe('invalid input', () => {
    const bad: Array<[string, () => unknown]> = [
      ['items is not an array', () => calculateInvoice(null as unknown as never[])],
      ['negative unitPrice', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unitPrice', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['Infinity unitPrice', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
      ['unitPrice with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
      ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
      ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ];

    for (const [name, run] of bad) {
      it(`throws RangeError for ${name}`, () => {
        expect(run).toThrow(RangeError);
      });
    }
  });
});
