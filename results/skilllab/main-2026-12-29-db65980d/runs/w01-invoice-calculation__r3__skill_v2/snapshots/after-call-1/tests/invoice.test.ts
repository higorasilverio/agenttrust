import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

const zeroTotals = {
  subtotalCents: 0,
  discountCents: 0,
  netCents: 0,
  taxCents: 0,
  totalCents: 0,
};

describe('calculateInvoice', () => {
  it('taxes the amount after the discount', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const values = {
      subtotalCents: 3000,
      discountCents: 300,
      netCents: 2700,
      taxCents: 540,
      totalCents: 3240,
    };
    expect(invoice).toEqual({ lines: [values], ...values });
  });

  it('rounds half a cent up and less than half down', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1, discountPercent: 10 },
        { unitPriceCents: 4, quantity: 1, discountPercent: 10 },
      ],
      { taxPercent: 10 },
    );
    expect(invoice.lines.map((l) => l.discountCents)).toEqual([1, 0]);
    expect(invoice.lines.map((l) => l.taxCents)).toEqual([0, 0]);
    expect(calculateInvoice([{ unitPriceCents: 5, quantity: 1 }], { taxPercent: 10 }).taxCents).toBe(1);
  });

  it('sums rounded line values, keeping line order', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1 },
        { unitPriceCents: 15, quantity: 1 },
      ],
      { taxPercent: 10 },
    );
    expect(invoice.lines.map((l) => l.subtotalCents)).toEqual([5, 15]);
    expect(invoice.taxCents).toBe(3);
    expect(invoice.totalCents).toBe(23);
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zeroTotals });
  });

  it('checks taxPercent even with no lines', () => {
    for (const taxPercent of [-1, 101, 1.5, NaN]) {
      expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
    }
  });

  it.each([
    { unitPriceCents: -1, quantity: 1 },
    { unitPriceCents: 1.5, quantity: 1 },
    { unitPriceCents: 1, quantity: 0 },
    { unitPriceCents: 1, quantity: 1.5 },
    { unitPriceCents: 1, quantity: 1, discountPercent: -1 },
    { unitPriceCents: 1, quantity: 1, discountPercent: 101 },
    { unitPriceCents: 1, quantity: 1, discountPercent: 0.5 },
  ])('rejects invalid line %o among valid ones', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, bad], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = Object.freeze([Object.freeze({ unitPriceCents: 100, quantity: 2 })]);
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(lines as never, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 10 });
  });
});
