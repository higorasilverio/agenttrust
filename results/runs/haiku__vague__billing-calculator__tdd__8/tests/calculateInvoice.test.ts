import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: prices are dollars; result is exact whole cents.
  it('converts dollar prices to exact cents and multiplies by quantity', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000,
      discountCents: 0,
      taxCents: 0,
      totalCents: 2000,
    });
  });

  it('avoids floating point drift (0.1 * 3 is exactly 30 cents)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('returns all zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // Requirement: discount applies to each line before tax.
  it('applies the invoice discount to each line before tax', () => {
    // 10.00 with 10% off -> 9.00 taxable; 10% tax on 9.00 -> 0.90
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
        discountPercent: 10,
      }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 90,
      totalCents: 990,
    });
  });

  // Requirement: each line has its own tax rate.
  it('uses each line\'s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(invoice.taxCents).toBe(100 + 200);
    expect(invoice.totalCents).toBe(2000 + 300);
  });

  it('defaults tax rate and discount to zero', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }])).toEqual({
      subtotalCents: 500,
      discountCents: 0,
      taxCents: 0,
      totalCents: 500,
    });
  });

  // Requirement: round half up to the cent on each line.
  it('rounds half up on the tax of a single line (2.5 cents -> 3)', () => {
    // 0.05 at 50% tax = 2.5 cents -> 3
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(3);
  });

  it('rounds half up on the discount of a single line (2.5 cents -> 3)', () => {
    // 0.05 with 50% discount = 2.5 cents discount -> 3
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  it('rounds half up for fractional tax rates (8.25% of 10.00 = 82.5 -> 83 cents)', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  // Requirement: round per line, then add lines (not round the sum).
  it('rounds each line separately and then adds the lines', () => {
    // Each line: 2.5 cents tax -> 3. Summed-then-rounded would give 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.totalCents).toBe(10 + 6);
  });

  it('rounds the discount per line before tax is computed', () => {
    // Line 1: 0.05 with 50% off -> discount 3 (2.5 rounded up), taxable 2
    const invoice = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }],
      { discountPercent: 50 },
    );
    // taxable 2 cents at 50% -> 1 cent tax
    expect(invoice.discountCents).toBe(3);
    expect(invoice.taxCents).toBe(1);
    expect(invoice.totalCents).toBe(2 + 1);
  });

  it('applies a 100% discount to produce zero tax and total', () => {
    expect(
      calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 }),
    ).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // Requirement: invalid input throws RangeError.
  describe('invalid input', () => {
    it.each([
      ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity unit price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['unit price with more than 2 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ] as const)('throws RangeError for %s', (_label, items) => {
      expect(() => calculateInvoice([...items])).toThrow(RangeError);
    });

    it.each([-1, 100.01, 101, NaN])('throws RangeError for discountPercent %s', (discountPercent) => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
        RangeError,
      );
    });
  });
});
