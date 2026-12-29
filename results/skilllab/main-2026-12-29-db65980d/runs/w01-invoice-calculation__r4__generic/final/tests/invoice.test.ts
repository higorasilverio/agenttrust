import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zeroTotals = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('discounts first, then taxes the net amount', () => {
    const result = calculateInvoice([{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }], { taxPercent: 20 });
    const line = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(result).toEqual({ lines: [line], ...line });
  });

  it.each([
    [149, 1],
    [150, 2],
    [151, 2],
  ])('rounds discount and tax half up (%i cents at 1%%)', (price, expected) => {
    const discounted = calculateInvoice([{ unitPriceCents: price, quantity: 1, discountPercent: 1 }], { taxPercent: 0 });
    expect(discounted.discountCents).toBe(expected);
    const taxed = calculateInvoice([{ unitPriceCents: price, quantity: 1 }], { taxPercent: 1 });
    expect(taxed.taxCents).toBe(expected);
  });

  it('sums rounded line values without rounding again, keeping order', () => {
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

  it('handles 100% discount and tax', () => {
    const result = calculateInvoice([{ unitPriceCents: 999, quantity: 1, discountPercent: 100 }], { taxPercent: 100 });
    expect(result).toMatchObject({ discountCents: 999, netCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zeroTotals });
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
  ])('rejects a bad line %o among good ones', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ unitPriceCents: 100, quantity: 2 })];
    Object.freeze(lines);
    const options = Object.freeze({ taxPercent: 5 });
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 5 });
  });
});
