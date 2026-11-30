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

  it('sums simple lines exactly without tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('avoids floating-point drift in prices', () => {
    // 1.1 * 3 is 3.3000000000000003 in binary floats; the invoice must be exactly 330 cents.
    const result = calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]);
    expect(result.subtotalCents).toBe(330);
    expect(result.totalCents).toBe(330);
  });

  it('applies the discount before tax', () => {
    // 10000 - 10% discount = 9000; 8.25% tax on 9000 = 742.5 -> 743 (half up).
    expect(
      calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
        { discountPercent: 10 },
      ),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 743,
      totalCents: 9743,
    });
  });

  it('rounds half up on tax for a line', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent.
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
  });

  it('rounds half up on the discount for a line', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents discount, net 2 cents.
    const result = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(result.discountCents).toBe(3);
    expect(result.totalCents).toBe(2);
  });

  it('rounds each line before adding the lines', () => {
    // Each line: 5 cents * 50% = 2.5 -> 3 cents tax. Two lines -> 6, not round(5).
    const result = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(result.taxCents).toBe(6);
    expect(result.totalCents).toBe(10 + 6);
  });

  it('uses per-line tax rates', () => {
    const result = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(result.taxCents).toBe(200);
    expect(result.subtotalCents).toBe(5000);
    expect(result.totalCents).toBe(5200);
  });

  it('keeps total equal to subtotal minus discount plus tax', () => {
    const result = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.33, quantity: 7, taxRatePercent: 13 },
      ],
      { discountPercent: 12.5 },
    );
    expect(result.totalCents).toBe(result.subtotalCents - result.discountCents + result.taxCents);
  });

  it('accepts a 100% discount and a 100% tax rate', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 100 }]).taxCents).toBe(500);
  });

  describe('invalid input', () => {
    const bad: Array<[string, () => unknown]> = [
      ['items not an array', () => calculateInvoice(null as unknown as never[])],
      ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
      ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
      ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])],
      ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
      ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
      ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
      ['tax rate above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])],
      ['discount above 100', () => calculateInvoice([], { discountPercent: 101 })],
      ['negative discount', () => calculateInvoice([], { discountPercent: -5 })],
      ['infinite discount', () => calculateInvoice([], { discountPercent: Infinity })],
    ];

    for (const [name, fn] of bad) {
      it(`throws RangeError for ${name}`, () => {
        expect(fn).toThrow(RangeError);
      });
    }
  });
});
