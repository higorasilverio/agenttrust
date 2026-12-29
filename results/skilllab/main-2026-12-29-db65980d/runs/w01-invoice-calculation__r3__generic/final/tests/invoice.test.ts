import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('discounts first, then taxes the net amount', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const line = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(result).toEqual({ lines: [line], ...line });
  });

  it('rounds half a cent up and less than half down', () => {
    const [half] = calculateInvoice([{ unitPriceCents: 5, quantity: 1, discountPercent: 10 }], { taxPercent: 0 }).lines;
    expect(half.discountCents).toBe(1); // 0.5
    const [tax] = calculateInvoice([{ unitPriceCents: 50, quantity: 1 }], { taxPercent: 29 }).lines;
    expect(tax.taxCents).toBe(15); // 14.5
    const [below] = calculateInvoice([{ unitPriceCents: 49, quantity: 1 }], { taxPercent: 1 }).lines;
    expect(below.taxCents).toBe(0); // 0.49
  });

  it('sums rounded line values in input order without rounding again', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1 },
        { unitPriceCents: 15, quantity: 1 },
      ],
      { taxPercent: 10 },
    );
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 2]);
    expect(result).toMatchObject({ subtotalCents: 20, discountCents: 0, netCents: 20, taxCents: 3, totalCents: 23 });
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zero });
  });

  it('accepts the boundary values', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 0, quantity: 1 },
        { unitPriceCents: 100, quantity: 1, discountPercent: 100 },
      ],
      { taxPercent: 100 },
    );
    expect(result).toMatchObject({ discountCents: 100, totalCents: 0 });
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { unitPriceCents: NaN },
    { quantity: 0 },
    { quantity: 1.5 },
    { quantity: Infinity },
    { discountPercent: -1 },
    { discountPercent: 101 },
    { discountPercent: 2.5 },
  ])('throws RangeError for an invalid line %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it.each([-1, 101, 7.5, NaN])('throws RangeError for taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ unitPriceCents: 100, quantity: 2 })];
    const options = Object.freeze({ taxPercent: 5 });
    Object.freeze(lines);
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 5 });
  });
});
