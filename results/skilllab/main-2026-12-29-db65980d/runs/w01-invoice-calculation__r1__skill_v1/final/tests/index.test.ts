import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zeroTotals = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('applies the discount before tax', () => {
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
  ])('rounds discount and tax of 1%% of %i half up to %i', (cents, expected) => {
    const line = { unitPriceCents: cents, quantity: 1 };
    expect(calculateInvoice([{ ...line, discountPercent: 1 }], { taxPercent: 0 }).discountCents).toBe(expected);
    expect(calculateInvoice([line], { taxPercent: 1 }).taxCents).toBe(expected);
  });

  it('rounds per line, sums without rounding again, and keeps order', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1 },
        { unitPriceCents: 15, quantity: 1 },
      ],
      { taxPercent: 10 },
    );
    expect(result.lines.map((l) => l.subtotalCents)).toEqual([5, 15]);
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 2]);
    expect(result).toMatchObject({ subtotalCents: 20, discountCents: 0, netCents: 20, taxCents: 3, totalCents: 23 });
  });

  it('accepts the boundary values', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 0, quantity: 1 },
        { unitPriceCents: 100, quantity: 1, discountPercent: 100 },
      ],
      { taxPercent: 100 },
    );
    expect(result.totalCents).toBe(0);
  });

  it('returns zero totals for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zeroTotals });
  });

  it.each([-1, 101, 1.5, NaN, Infinity])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { unitPriceCents: NaN },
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
    const lines: InvoiceLine[] = [{ unitPriceCents: 100, quantity: 2 }];
    Object.freeze(lines[0]);
    Object.freeze(lines);
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
    expect(options).toEqual({ taxPercent: 10 });
  });
});
