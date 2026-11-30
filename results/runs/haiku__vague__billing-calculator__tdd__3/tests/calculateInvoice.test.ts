import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  // Requirement: prices are dollars; the result is exact whole cents.
  it('converts dollar prices to whole cents without float drift', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 30,
      discountCents: 0,
      taxCents: 0,
      totalCents: 30,
    });
  });

  it('computes subtotal as unit price times quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(invoice.subtotalCents).toBe(2000);
    expect(invoice.totalCents).toBe(2000);
  });

  // Requirement: no options argument means no discount.
  it('defaults to no discount when options are omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  // Requirement: tax rate defaults to 0.
  it('defaults tax rate to 0 when taxRatePercent is omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  // Requirement: discount is applied to each line before tax.
  it('applies the discount before tax', () => {
    // 100.00 with 10% off -> 90.00 taxable; 8.25% tax on 90.00 = 7.425 -> 7.43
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

  // Requirement: discount rounds half up per line.
  it('rounds the line discount half up', () => {
    // 0.05 * 1 = 5 cents; 50% = 2.5 cents -> 3 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], {
      discountPercent: 50,
    });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(2);
  });

  // Requirement: tax rounds half up on each line, then lines are summed.
  it('rounds tax half up per line, then sums the lines', () => {
    // Each line: 5 cents at 50% = 2.5 -> 3 cents; two lines -> 6 total.
    // Taxing the summed 10 cents at 50% would give 5, so this checks per-line rounding.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.subtotalCents).toBe(10);
    expect(invoice.taxCents).toBe(6);
    expect(invoice.totalCents).toBe(16);
  });

  // Requirement: each line has its own tax rate.
  it('uses each line’s own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(100 + 100);
    expect(invoice.subtotalCents).toBe(3000);
    expect(invoice.totalCents).toBe(3200);
  });

  // Requirement: totals are the sums of the per-line results.
  it('totals equal subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(
      invoice.subtotalCents - invoice.discountCents + invoice.taxCents,
    );
  });

  // Edge cases.
  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts a 0% and 100% discount', () => {
    const none = calculateInvoice([{ unitPrice: 7, quantity: 1 }], { discountPercent: 0 });
    expect(none.totalCents).toBe(700);
    const all = calculateInvoice([{ unitPrice: 7, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 100,
    });
    expect(all.discountCents).toBe(700);
    expect(all.taxCents).toBe(0);
    expect(all.totalCents).toBe(0);
  });

  it('accepts a quantity of 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 8 }]);
    expect(invoice).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  // Requirement: invalid input throws RangeError.
  describe('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };

    it.each([
      ['negative unit price', [{ ...ok, unitPrice: -1 }], undefined],
      ['NaN unit price', [{ ...ok, unitPrice: NaN }], undefined],
      ['infinite unit price', [{ ...ok, unitPrice: Infinity }], undefined],
      ['unit price with 3 decimals', [{ ...ok, unitPrice: 1.005 }], undefined],
      ['negative quantity', [{ ...ok, quantity: -1 }], undefined],
      ['fractional quantity', [{ ...ok, quantity: 1.5 }], undefined],
      ['NaN quantity', [{ ...ok, quantity: NaN }], undefined],
      ['negative tax rate', [{ ...ok, taxRatePercent: -1 }], undefined],
      ['NaN tax rate', [{ ...ok, taxRatePercent: NaN }], undefined],
      ['discount below 0', [ok], { discountPercent: -0.01 }],
      ['discount above 100', [ok], { discountPercent: 100.01 }],
      ['NaN discount', [ok], { discountPercent: NaN }],
    ])('%s', (_name, items, options) => {
      expect(() =>
        calculateInvoice(items as any, options as any),
      ).toThrow(RangeError);
    });
  });
});
