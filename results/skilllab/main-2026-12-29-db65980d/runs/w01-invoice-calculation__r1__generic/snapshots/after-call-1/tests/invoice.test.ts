import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

describe('calculateInvoice', () => {
  it('computes the discount, then tax on the net', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const expected = {
      subtotalCents: 3000,
      discountCents: 300,
      netCents: 2700,
      taxCents: 540,
      totalCents: 3240,
    };
    expect(invoice).toEqual({ lines: [expected], ...expected });
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds 1%% of %i half up to %i for discount and tax', (cents, rounded) => {
    const price = { unitPriceCents: cents, quantity: 1 };
    const discounted = calculateInvoice([{ ...price, discountPercent: 1 }], { taxPercent: 0 });
    expect(discounted.discountCents).toBe(rounded);
    expect(calculateInvoice([price], { taxPercent: 1 }).taxCents).toBe(rounded);
  });

  it('rounds per line, sums without re-rounding and keeps the order', () => {
    const half = { unitPriceCents: 5, quantity: 1, discountPercent: 10 };
    const invoice = calculateInvoice([half, line, half], { taxPercent: 10 });
    expect(invoice.lines.map((l) => l.subtotalCents)).toEqual([5, 100, 5]);
    expect(invoice).toMatchObject({
      subtotalCents: 110,
      discountCents: 2,
      netCents: 108,
      taxCents: 10,
      totalCents: 118,
    });
  });

  it('accepts the boundary values', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1 }, { ...line, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(invoice.totalCents).toBe(0);
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [],
      subtotalCents: 0,
      discountCents: 0,
      netCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it.each([-1, 101, 1.5, NaN, Infinity])('rejects taxPercent %s with no lines', (taxPercent) => {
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
  ])('rejects a bad line: %o', (bad) => {
    expect(() => calculateInvoice([line, { ...line, ...bad }], { taxPercent: 0 })).toThrow(
      RangeError,
    );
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
