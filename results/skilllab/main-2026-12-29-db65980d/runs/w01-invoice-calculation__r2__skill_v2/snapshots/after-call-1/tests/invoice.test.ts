import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

const zeroTotals = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('applies the discount before tax', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    expect(invoice.lines).toEqual([
      { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 },
    ]);
  });

  it('treats a missing discount as 0', () => {
    const invoice = calculateInvoice([{ unitPriceCents: 500, quantity: 1 }], { taxPercent: 0 });
    expect(invoice.discountCents).toBe(0);
    expect(invoice.totalCents).toBe(500);
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds discount and tax half up for %i cents at 1%%', (unitPriceCents, expected) => {
    const line = { unitPriceCents, quantity: 1 };
    expect(calculateInvoice([{ ...line, discountPercent: 1 }], { taxPercent: 0 }).discountCents).toBe(expected);
    expect(calculateInvoice([line], { taxPercent: 1 }).taxCents).toBe(expected);
  });

  it('rounds per line and sums without rounding again, keeping order', () => {
    const invoice = calculateInvoice(
      [
        { unitPriceCents: 50, quantity: 1 },
        { unitPriceCents: 150, quantity: 1 },
        { unitPriceCents: 50, quantity: 1 },
      ],
      { taxPercent: 1 },
    );
    expect(invoice.lines.map((line) => line.subtotalCents)).toEqual([50, 150, 50]);
    expect(invoice).toMatchObject({
      subtotalCents: 250,
      discountCents: 0,
      netCents: 250,
      taxCents: 4,
      totalCents: 254,
    });
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zeroTotals });
  });

  it('accepts the boundary values', () => {
    const invoice = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(invoice).toMatchObject(zeroTotals);
  });

  it.each([-1, 101, 1.5, NaN, Infinity])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { unitPriceCents: NaN },
    { quantity: 0 },
    { quantity: 1.5 },
    { quantity: Infinity },
    { discountPercent: -1 },
    { discountPercent: 101 },
    { discountPercent: 0.5 },
  ])('rejects an invalid line %o among valid ones', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ unitPriceCents: 100, quantity: 2 })];
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(Object.freeze(lines) as typeof lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
  });
});
