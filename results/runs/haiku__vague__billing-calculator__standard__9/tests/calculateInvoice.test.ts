import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  describe('basic totals', () => {
    it('returns zeros for an empty item list', () => {
      expect(calculateInvoice([])).toEqual({
        subtotalCents: 0,
        discountCents: 0,
        taxCents: 0,
        totalCents: 0,
      });
    });

    it('computes subtotal in exact cents without tax or discount', () => {
      expect(calculateInvoice([{ unitPrice: 10, quantity: 3 }])).toEqual({
        subtotalCents: 3000,
        discountCents: 0,
        taxCents: 0,
        totalCents: 3000,
      });
    });

    it('avoids floating point drift for prices like 0.1', () => {
      const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
      expect(r.subtotalCents).toBe(30);
      expect(r.totalCents).toBe(30);
    });

    it('sums multiple lines', () => {
      const r = calculateInvoice([
        { unitPrice: 1.1, quantity: 2 },
        { unitPrice: 2.25, quantity: 4 },
      ]);
      expect(r.subtotalCents).toBe(220 + 900);
      expect(r.totalCents).toBe(1120);
    });
  });

  describe('tax', () => {
    it('rounds half up to the cent (8.25% of 10.00 is 0.825 -> 83 cents)', () => {
      const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
      expect(r.taxCents).toBe(83);
      expect(r.totalCents).toBe(1083);
    });

    it('rounds each line before adding lines', () => {
      // Each line tax is 2.5 cents -> rounds to 3 each, total 6.
      // Aggregating before rounding would give 5.
      const r = calculateInvoice([
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      ]);
      expect(r.taxCents).toBe(6);
      expect(r.totalCents).toBe(10 + 6);
    });

    it('applies a different rate per line', () => {
      const r = calculateInvoice([
        { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
        { unitPrice: 20, quantity: 1 },
      ]);
      expect(r.taxCents).toBe(1000);
      expect(r.subtotalCents).toBe(17000);
    });

    it('treats a missing tax rate as 0', () => {
      const r = calculateInvoice([{ unitPrice: 9.99, quantity: 1 }]);
      expect(r.taxCents).toBe(0);
      expect(r.totalCents).toBe(999);
    });

    it('handles tiny tax rates exactly', () => {
      // 0.0001% of 1,000,000.00 = 1.00 -> 100 cents
      const r = calculateInvoice([{ unitPrice: 1000000, quantity: 1, taxRatePercent: 0.0001 }]);
      expect(r.taxCents).toBe(100);
    });
  });

  describe('discount', () => {
    it('applies discount to each line before tax', () => {
      // 100.00 - 10% = 90.00, tax 10% of 90.00 = 9.00
      const r = calculateInvoice(
        [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
        { discountPercent: 10 },
      );
      expect(r).toEqual({
        subtotalCents: 10000,
        discountCents: 1000,
        taxCents: 900,
        totalCents: 9900,
      });
    });

    it('rounds the discount half up per line', () => {
      // 0.05 with 50% off = 2.5 cents discount -> 3 cents
      const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
      expect(r.discountCents).toBe(3);
      expect(r.totalCents).toBe(2);
    });

    it('rounds discount and tax separately per line', () => {
      // 19.99 with 10% off -> discount 1.999 -> 200; taxable 1799; tax 0
      const r = calculateInvoice(
        [{ unitPrice: 19.99, quantity: 1, taxRatePercent: 0 }],
        { discountPercent: 10 },
      );
      expect(r).toEqual({
        subtotalCents: 1999,
        discountCents: 200,
        taxCents: 0,
        totalCents: 1799,
      });
    });

    it('accepts 0 and 100 as discount bounds', () => {
      const items = [{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }];
      expect(calculateInvoice(items, { discountPercent: 0 }).discountCents).toBe(0);
      const full = calculateInvoice(items, { discountPercent: 100 });
      expect(full.discountCents).toBe(1000);
      expect(full.taxCents).toBe(0);
      expect(full.totalCents).toBe(0);
    });

    it('defaults discount to 0 when options are omitted', () => {
      const a = calculateInvoice([{ unitPrice: 3, quantity: 1 }]);
      const b = calculateInvoice([{ unitPrice: 3, quantity: 1 }], {});
      expect(a).toEqual(b);
      expect(a.discountCents).toBe(0);
    });
  });

  describe('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };

    it.each([
      ['items is not an array', () => calculateInvoice(null as unknown as never[])],
      ['item is null', () => calculateInvoice([null as unknown as typeof ok])],
      ['unitPrice is negative', () => calculateInvoice([{ ...ok, unitPrice: -1 }])],
      ['unitPrice is NaN', () => calculateInvoice([{ ...ok, unitPrice: NaN }])],
      ['unitPrice is Infinity', () => calculateInvoice([{ ...ok, unitPrice: Infinity }])],
      ['unitPrice has 3 decimals', () => calculateInvoice([{ ...ok, unitPrice: 1.005 }])],
      ['quantity is negative', () => calculateInvoice([{ ...ok, quantity: -1 }])],
      ['quantity is fractional', () => calculateInvoice([{ ...ok, quantity: 1.5 }])],
      ['quantity is NaN', () => calculateInvoice([{ ...ok, quantity: NaN }])],
      ['taxRatePercent is negative', () => calculateInvoice([{ ...ok, taxRatePercent: -5 }])],
      ['taxRatePercent is NaN', () => calculateInvoice([{ ...ok, taxRatePercent: NaN }])],
      ['discountPercent above 100', () => calculateInvoice([ok], { discountPercent: 100.01 })],
      ['discountPercent is negative', () => calculateInvoice([ok], { discountPercent: -1 })],
      ['discountPercent is NaN', () => calculateInvoice([ok], { discountPercent: NaN })],
    ])('throws when %s', (_label, fn) => {
      expect(fn).toThrow(RangeError);
    });
  });
});
