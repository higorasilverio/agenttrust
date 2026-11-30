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

  it('sums line subtotals exactly when prices are float-prone', () => {
    // 0.1 * 3 is 0.30000000000000004 in floating point.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('uses no discount and no tax by default', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.99, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 597,
      discountCents: 0,
      taxCents: 0,
      totalCents: 597,
    });
  });

  it('applies the discount before tax', () => {
    // 100.00 less 10% = 90.00; tax 8.25% of 90.00 = 7.425 -> 7.43 (half up).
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

  it('rounds a half cent up on a line', () => {
    // 0.05 at 10% tax = 0.5 cents -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(6);
  });

  it('rounds half up on the discount, not half to even', () => {
    // 0.05 less 50% = 0.025 discount -> 3 cents (2.5 rounds up), net 2 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('rounds tax per line before summing, not on the aggregate', () => {
    // Each line has 0.5 cents of tax -> 1 cent each -> 2 cents total.
    // Rounding the aggregate (1.0 cent) would give 1 cent instead.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  it('gives each line its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 30, quantity: 2, taxRatePercent: 10 },
    ]);
    // Tax: 10.00 * 5% = 0.50; 0.00 * 0% = 0; 60.00 * 10% = 6.00 -> 6.50 total tax.
    expect(invoice.subtotalCents).toBe(9000);
    expect(invoice.taxCents).toBe(650);
    expect(invoice.totalCents).toBe(9650);
  });

  it('keeps total equal to subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.33, quantity: 11, taxRatePercent: 6.5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  it('accepts a 100% discount and a zero-price item', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 0, quantity: 5, taxRatePercent: 7 }, { unitPrice: 4, quantity: 1 }],
      { discountPercent: 100 },
    );
    expect(invoice).toEqual({
      subtotalCents: 400,
      discountCents: 400,
      taxCents: 0,
      totalCents: 0,
    });
  });

  describe('invalid input', () => {
    it('throws RangeError when items is not an array', () => {
      expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
    });

    it('throws RangeError for a negative unit price', () => {
      expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a price with more than 2 decimal places', () => {
      expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a non-finite price', () => {
      expect(() => calculateInvoice([{ unitPrice: Number.NaN, quantity: 1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    });

    it('throws RangeError for a negative or fractional quantity', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    });

    it('throws RangeError for a discount outside 0..100', () => {
      expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
      expect(() => calculateInvoice([], { discountPercent: Number.NaN })).toThrow(RangeError);
    });

    it('throws RangeError for a tax rate that is negative or non-finite', () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    });
  });
});
