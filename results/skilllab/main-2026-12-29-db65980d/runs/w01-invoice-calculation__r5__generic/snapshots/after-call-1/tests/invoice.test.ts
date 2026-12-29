import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

describe('calculateInvoice', () => {
  it('applies discount before tax', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    expect(result.lines[0]).toEqual({
      subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240,
    });
  });

  it.each([
    [49, 0],
    [50, 1],
    [51, 1],
    [150, 2],
    [250, 3],
  ])('rounds 1%% of %i cents to %i for discount and tax', (price, expected) => {
    const line = { unitPriceCents: price, quantity: 1 };
    expect(calculateInvoice([{ ...line, discountPercent: 1 }], { taxPercent: 0 }).discountCents).toBe(expected);
    expect(calculateInvoice([line], { taxPercent: 1 }).taxCents).toBe(expected);
  });

  it('rounds per line and sums in input order', () => {
    const line = { unitPriceCents: 5, quantity: 1, discountPercent: 10 };
    const result = calculateInvoice([line, { unitPriceCents: 100, quantity: 1 }, line], { taxPercent: 10 });
    expect(result.lines.map((l) => l.subtotalCents)).toEqual([5, 100, 5]);
    expect(result).toMatchObject({
      subtotalCents: 110, discountCents: 2, netCents: 108, taxCents: 10, totalCents: 118,
    });
  });

  it('handles 0% and 100%', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 999, quantity: 1, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(result).toMatchObject({ discountCents: 999, netCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0,
    });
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
  ])('rejects a bad line: %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [{ unitPriceCents: 100, quantity: 2 }];
    const options = { taxPercent: 5 };
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 5 });
  });
});
