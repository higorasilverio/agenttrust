import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: subtotal', () => {
  it('converts dollar prices to exact cents and multiplies by quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 10.5, quantity: 2 }]);
    expect(invoice.subtotalCents).toBe(2100);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(2100);
  });

  it('sums several lines exactly (0.1 + 0.2 style float errors do not leak)', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a zero unit price', () => {
    const invoice = calculateInvoice([{ unitPrice: 0, quantity: 5 }]);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('calculateInvoice: discount', () => {
  it('applies the discount percent to each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {
      discountPercent: 15,
    });
    expect(invoice.subtotalCents).toBe(1000);
    expect(invoice.discountCents).toBe(150);
    expect(invoice.totalCents).toBe(850);
  });

  it('rounds the line discount half up to the cent', () => {
    // 0.05 dollars = 5 cents, 50% = 2.5 cents -> 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('a 0% discount (default) changes nothing', () => {
    const invoice = calculateInvoice([{ unitPrice: 7.77, quantity: 3 }], {
      discountPercent: 0,
    });
    expect(invoice.discountCents).toBe(0);
    expect(invoice.totalCents).toBe(2331);
  });

  it('a 100% discount makes the lines free', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 12.34, quantity: 2, taxRatePercent: 8.25 }],
      { discountPercent: 100 },
    );
    expect(invoice.discountCents).toBe(2468);
    expect(invoice.taxCents).toBe(0);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('calculateInvoice: tax', () => {
  it('applies the tax rate to each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(200);
    expect(invoice.totalCents).toBe(2200);
  });

  it('accepts fractional percentages such as 8.25', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    // 10000 * 8.25% = 825 exactly
    expect(invoice.taxCents).toBe(825);
  });

  it('calculates tax on the discounted line, not the original line', () => {
    // $100 less 10% = $90 net; 8.25% of 9000 cents = 742.5 -> 743 (half up)
    const invoice = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(1000);
    expect(invoice.taxCents).toBe(743);
    expect(invoice.totalCents).toBe(9743);
  });

  it('rounds the line tax half up to the cent', () => {
    // 10 cents * 5% = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]);
    expect(invoice.taxCents).toBe(1);
  });

  it('rounds each line before summing, so two half-cent lines give 2 cents', () => {
    // Summing first would give 1 cent (0.5 + 0.5 = 1.0 -> 1), but per-line rounding gives 1 + 1
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(22);
  });

  it('supports a different tax rate on each line', () => {
    const invoice = calculateInvoice([
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.subtotalCents).toBe(10000);
    expect(invoice.taxCents).toBe(500);
    expect(invoice.totalCents).toBe(10500);
  });

  it('defaults the tax rate to 0 when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('calculateInvoice: totals', () => {
  it('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(invoice.totalCents).toBe(
      invoice.subtotalCents - invoice.discountCents + invoice.taxCents,
    );
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a non-finite unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative or non-integer quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects a discount below 0 or above 100', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
    ).toThrow(RangeError);
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }),
    ).toThrow(RangeError);
  });

  it('rejects a negative tax rate', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]),
    ).toThrow(RangeError);
  });

  it('rejects a tax rate with more than 2 decimal places', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }]),
    ).toThrow(RangeError);
  });
});
