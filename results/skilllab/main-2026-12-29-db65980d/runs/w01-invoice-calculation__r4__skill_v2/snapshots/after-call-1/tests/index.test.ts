import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

describe('calculateInvoice', () => {
  it('computes discount first, then tax on the net', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const expected = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(result).toEqual({ lines: [expected], ...expected });
  });

  it.each([
    [49, 0],
    [50, 1],
    [51, 1],
  ])('rounds %i hundredths of a cent half up to %i', (cents, rounded) => {
    const discount = calculateInvoice([{ unitPriceCents: cents, quantity: 1, discountPercent: 1 }], { taxPercent: 0 });
    const tax = calculateInvoice([{ unitPriceCents: cents, quantity: 1 }], { taxPercent: 1 });
    expect(discount.discountCents).toBe(rounded);
    expect(tax.taxCents).toBe(rounded);
  });

  it('rounds per line and sums in input order without re-rounding', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 5, quantity: 1 }, { unitPriceCents: 15, quantity: 1 }],
      { taxPercent: 10 },
    );
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 2]);
    expect(result).toMatchObject({ subtotalCents: 20, discountCents: 0, netCents: 20, taxCents: 3, totalCents: 23 });
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 10 })).toEqual({
      lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0,
    });
  });

  it('accepts boundary values', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1 }, { ...line, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(result).toMatchObject({ discountCents: 100, totalCents: 0 });
  });

  it.each([-1, 101, 1.5, NaN])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { unitPriceCents: Infinity },
    { quantity: 0 },
    { quantity: 1.5 },
    { discountPercent: -1 },
    { discountPercent: 101 },
    { discountPercent: 0.5 },
  ])('rejects a bad line %o', (bad) => {
    expect(() => calculateInvoice([line, { ...line, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [{ ...line }];
    const options = { taxPercent: 5 };
    calculateInvoice(lines, options);
    expect(lines).toEqual([line]);
    expect(options).toEqual({ taxPercent: 5 });
  });
});
