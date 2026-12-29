import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('taxes the amount after the discount', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    expect(invoice.lines).toEqual([
      { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 },
    ]);
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds discount and tax half up for %i cents at 1 percent', (cents, expected) => {
    const discounted = calculateInvoice(
      [{ unitPriceCents: cents, quantity: 1, discountPercent: 1 }],
      { taxPercent: 0 },
    );
    const taxed = calculateInvoice([{ unitPriceCents: cents, quantity: 1 }], { taxPercent: 1 });
    expect(discounted.discountCents).toBe(expected);
    expect(taxed.taxCents).toBe(expected);
  });

  it('sums rounded line values without rounding again, keeping line order', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1 },
        { unitPriceCents: 15, quantity: 1 },
      ],
      { taxPercent: 10 },
    );
    expect(invoice.lines.map((line) => line.taxCents)).toEqual([1, 2]);
    expect(invoice).toMatchObject({
      subtotalCents: 20,
      discountCents: 0,
      netCents: 20,
      taxCents: 3,
      totalCents: 23,
    });
  });

  it('accepts the boundary values', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 0, quantity: 1, discountPercent: 0 },
        { unitPriceCents: 200, quantity: 1, discountPercent: 100 },
      ],
      { taxPercent: 100 },
    );
    expect(invoice).toMatchObject({ subtotalCents: 200, discountCents: 200, totalCents: 0 });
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

  it.each([-1, 101, 1.5, NaN])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { unitPriceCents: Infinity },
    { quantity: 0 },
    { quantity: 1.5 },
    { discountPercent: -1 },
    { discountPercent: 101 },
    { discountPercent: 0.5 },
    { discountPercent: null as unknown as number },
  ])('rejects the whole invoice for one bad line: %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [{ unitPriceCents: 100, quantity: 2 }];
    const options = { taxPercent: 10 };
    lines.forEach((line) => Object.freeze(line));
    Object.freeze(lines);
    Object.freeze(options);

    calculateInvoice(lines, options);

    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 10 });
  });
});
