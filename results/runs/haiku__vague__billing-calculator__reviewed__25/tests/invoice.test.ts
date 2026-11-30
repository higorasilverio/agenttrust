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

  it('computes subtotal and tax with no discount', () => {
    // 3 x $10.00 = 3000 cents; 8.25% of 3000 = 247.5 -> 248 (half up)
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]),
    ).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 248, totalCents: 3248 });
  });

  it('is exact for prices that are not binary-friendly', () => {
    // 3 x $19.99 = 5997 cents exactly; no tax
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('applies the invoice discount to each line before tax', () => {
    // $100.00 with 10% off -> discount 1000, net 9000; tax 10% of 9000 = 900
    expect(
      calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      ),
    ).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  it('rounds the line discount half up', () => {
    // $0.05 with 10% off -> discount 0.5 cents -> 1; net 4 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 5,
      discountCents: 1,
      taxCents: 0,
      totalCents: 4,
    });
  });

  it('rounds the line tax half up', () => {
    // $0.10 at 5% -> 0.5 cents -> 1
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    // $1.01 at 8.25% -> 8.3325 cents -> 8
    expect(calculateInvoice([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(
      8,
    );
    // $1.03 at 8.25% -> 8.4975 cents -> 8; $1.06 at 8.25% -> 8.745 cents -> 9
    expect(calculateInvoice([{ unitPrice: 1.06, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(
      9,
    );
  });

  it('rounds tax per line and then adds the lines', () => {
    // Each line's tax is 0.5 cents -> rounds to 1 each, so total tax is 2 (not 1)
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
    // Subtotal 20 cents + tax 2 cents
    expect(invoice.subtotalCents).toBe(20);
    expect(invoice.totalCents).toBe(22);
  });

  it('uses a separate tax rate for each line', () => {
    // Line A: 1000 cents at 10% = 100; Line B: 1000 cents at 0% = 0
    expect(
      calculateInvoice([
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1 },
      ]),
    ).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 100, totalCents: 2100 });
  });

  it('accepts a discount of exactly 0 and exactly 100', () => {
    const items = [{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }];
    expect(calculateInvoice(items, { discountPercent: 0 }).totalCents).toBe(1100);
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input throws RangeError', () => {
    it('rejects a price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects negative, NaN, or infinite prices', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('rejects quantities that are negative, fractional, or not finite', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
    });

    it('rejects a negative or non-finite tax rate', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
        RangeError,
      );
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
      ).toThrow(RangeError);
    });

    it('rejects a discount outside 0 to 100', () => {
      expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
    });

    it('rejects items that are not an array', () => {
      expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
    });
  });
});
