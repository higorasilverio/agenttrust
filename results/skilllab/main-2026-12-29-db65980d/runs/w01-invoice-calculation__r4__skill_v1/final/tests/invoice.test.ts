import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('applies tax after the discount', () => {
    const [line] = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    ).lines;
    expect(line).toEqual({ subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 });
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds 1%% of %i cents half up to %i, for discount and tax', (cents, expected) => {
    const line = { unitPriceCents: cents, quantity: 1 };
    expect(calculateInvoice([{ ...line, discountPercent: 1 }], { taxPercent: 0 }).discountCents).toBe(expected);
    expect(calculateInvoice([line], { taxPercent: 1 }).taxCents).toBe(expected);
  });

  it('sums the rounded line values, in input order', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 50, quantity: 1, discountPercent: 1 },
        { unitPriceCents: 50, quantity: 3, discountPercent: 1 },
        { unitPriceCents: 50, quantity: 1 },
      ],
      { taxPercent: 1 },
    );
    expect(invoice.lines.map((l) => l.subtotalCents)).toEqual([50, 150, 50]);
    // Discounts per line: 1 + 2 + 0. Tax per line: 0 + 1 + 1.
    expect(invoice).toMatchObject({ subtotalCents: 250, discountCents: 3, netCents: 247, taxCents: 2, totalCents: 249 });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zero });
  });

  it('accepts the boundary values', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1 }, { unitPriceCents: 100, quantity: 1, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(invoice.totalCents).toBe(0);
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
    { discountPercent: 2.5 },
  ])('rejects a bad line among good ones: %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ unitPriceCents: 100, quantity: 2 })];
    Object.freeze(lines);
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
  });
});
