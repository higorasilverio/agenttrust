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

  it('sums a line with no tax or discount', () => {
    expect(calculateInvoice([{ unitPrice: 12.34, quantity: 3 }])).toEqual({
      subtotalCents: 3702,
      discountCents: 0,
      taxCents: 0,
      totalCents: 3702,
    });
  });

  it('rounds tax half up to the cent', () => {
    // 0.05 * 10% = 0.5 cent -> rounds up to 1 cent.
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 5,
      discountCents: 0,
      taxCents: 1,
      totalCents: 6,
    });
  });

  it('rounds 8.25% tax on a single line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });

  it('rounds each line separately before summing', () => {
    // Each line: 0.05 * 10% = 0.5 -> 1 cent each; two lines -> 2 cents.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  it('applies the invoice discount to each line before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; tax 20% -> 18.00
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 20 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 1800,
      totalCents: 10800,
    });
  });

  it('rounds the discount half up per line', () => {
    // 0.05 with 50% discount -> 2.5 cents -> 3 cents discount, net 2 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  it('computes total as subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
        { unitPrice: 5.5, quantity: 3, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });

  it('is exact for prices that are not representable in binary floats', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  it('accepts a discount of exactly 0 and 100', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('throws RangeError for a discount outside 0-100', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('throws RangeError for negative or non-finite prices', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for prices with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws RangeError for invalid quantities', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('throws RangeError for a negative or non-finite tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });
});
