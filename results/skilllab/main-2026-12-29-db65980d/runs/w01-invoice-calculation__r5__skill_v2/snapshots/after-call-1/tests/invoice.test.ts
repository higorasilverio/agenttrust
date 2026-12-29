import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

const zeroTotals = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('discounts first, then taxes the net', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const line = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(result).toEqual({ lines: [line], ...line });
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds 1%% discount and tax on %i cents half up to %i', (price, expected) => {
    const discounted = calculateInvoice(
      [{ unitPriceCents: price, quantity: 1, discountPercent: 1 }],
      { taxPercent: 0 },
    );
    expect(discounted.discountCents).toBe(expected);
    const taxed = calculateInvoice([{ unitPriceCents: price, quantity: 1 }], { taxPercent: 1 });
    expect(taxed.taxCents).toBe(expected);
  });

  it('sums rounded line values in input order without rounding again', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 50, quantity: 1 },
        { unitPriceCents: 150, quantity: 1 },
        { unitPriceCents: 50, quantity: 1 },
      ],
      { taxPercent: 1 },
    );
    expect(result.lines.map((l) => l.subtotalCents)).toEqual([50, 150, 50]);
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 2, 1]);
    expect(result).toMatchObject({ subtotalCents: 250, netCents: 250, taxCents: 4, totalCents: 254 });
  });

  it('accepts boundary values', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 0, quantity: 1 },
        { unitPriceCents: 500, quantity: 1, discountPercent: 100 },
      ],
      { taxPercent: 100 },
    );
    expect(result).toMatchObject({ subtotalCents: 500, discountCents: 500, totalCents: 0 });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zeroTotals });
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
    { discountPercent: 2.5 },
  ])('rejects an invalid line among valid ones: %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [{ unitPriceCents: 100, quantity: 2 }];
    lines.forEach((line) => Object.freeze(line));
    Object.freeze(lines);
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
  });
});
