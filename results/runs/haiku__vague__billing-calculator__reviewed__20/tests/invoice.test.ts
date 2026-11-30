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

  it('computes subtotal and total for untaxed, undiscounted lines', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 3000,
    });
  });

  it('is exact where binary floats are not (0.1 * 3)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('rounds tax half up to the cent', () => {
    // 1.00 at 8.25% = 8.25 cents -> 8 cents
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(8);
    // 30.00 at 8.25% = 247.5 cents -> 248 cents (half up)
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(248);
    expect(invoice.totalCents).toBe(3248);
  });

  it('rounds half up for a discount', () => {
    // 0.05 with a 50% discount: 2.5 cents -> 3 cents discount, 2 cents net
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('applies the discount to each line before tax', () => {
    // 19.99 with 10% off: discount 199.9 -> 200, net 1799, tax 0 at 0%
    // 100.00 with 10% off: discount 1000, net 9000, tax 8.25% of 9000 = 742.5 -> 743
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 1 },
        { unitPrice: 100, quantity: 1, taxRatePercent: 8.25 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.subtotalCents).toBe(1999 + 10000);
    expect(invoice.discountCents).toBe(200 + 1000);
    expect(invoice.taxCents).toBe(743);
    expect(invoice.totalCents).toBe(1799 + 9000 + 743);
  });

  it('rounds tax per line and then adds the lines', () => {
    // Each line: 0.10 at 5% = 0.5 cents -> 1 cent each, total tax 2 cents.
    // Rounding the summed tax (1 cent) would be wrong.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(22);
  });

  it('treats a missing discount and tax rate as zero', () => {
    expect(calculateInvoice([{ unitPrice: 4.5, quantity: 2 }], {})).toEqual(
      calculateInvoice([{ unitPrice: 4.5, quantity: 2, taxRatePercent: 0 }], { discountPercent: 0 }),
    );
  });

  it('accepts a discount of 0 and 100', () => {
    const full = calculateInvoice([{ unitPrice: 7.77, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(full).toEqual({ subtotalCents: 1554, discountCents: 1554, taxCents: 0, totalCents: 0 });
  });

  it('throws RangeError for invalid prices', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid quantities', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid tax rates', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(
      RangeError,
    );
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(
      RangeError,
    );
  });

  it('throws RangeError for a discount outside 0 to 100', () => {
    expect(() => calculateInvoice([], { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('throws RangeError when items is not an array', () => {
    expect(() => calculateInvoice(null as unknown as [])).toThrow(RangeError);
  });
});
