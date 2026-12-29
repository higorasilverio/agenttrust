import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

describe('calculateInvoice', () => {
  it('computes lines in order and sums them', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 1000, quantity: 3, discountPercent: 10 },
        { unitPriceCents: 250, quantity: 2 },
      ],
      { taxPercent: 20 },
    );
    expect(result).toEqual({
      lines: [
        { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 },
        { subtotalCents: 500, discountCents: 0, netCents: 500, taxCents: 100, totalCents: 600 },
      ],
      subtotalCents: 3500,
      discountCents: 300,
      netCents: 3200,
      taxCents: 640,
      totalCents: 3840,
    });
  });

  it.each([
    [49, 0],
    [50, 1],
    [51, 1],
    [150, 2],
    [250, 3],
  ])('rounds half up: 1 percent of %i is %i', (cents, expected) => {
    const plain = { unitPriceCents: cents, quantity: 1 };
    const discounted = { ...plain, discountPercent: 1 };
    expect(calculateInvoice([discounted], { taxPercent: 0 }).discountCents).toBe(expected);
    expect(calculateInvoice([plain], { taxPercent: 1 }).taxCents).toBe(expected);
  });

  it('rounds per line, not on the totals', () => {
    const half = { unitPriceCents: 50, quantity: 1 };
    expect(calculateInvoice([half, half], { taxPercent: 1 }).taxCents).toBe(2);
  });

  it('accepts the limits', () => {
    const free = calculateInvoice([{ unitPriceCents: 0, quantity: 1 }], { taxPercent: 100 });
    expect(free.totalCents).toBe(0);
    const full = calculateInvoice([{ ...line, discountPercent: 100 }], { taxPercent: 100 });
    expect(full.totalCents).toBe(0);
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [],
      subtotalCents: 0,
      discountCents: 0,
      netCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it.each([-1, 101, 1.5, NaN, Infinity])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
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
    { discountPercent: 0.5 },
  ])('rejects an invalid line among valid ones: %o', (bad) => {
    expect(() => calculateInvoice([line, { ...line, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ ...line })];
    Object.freeze(lines);
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(lines, options);
    expect(lines).toEqual([line]);
    expect(options).toEqual({ taxPercent: 10 });
  });
});
