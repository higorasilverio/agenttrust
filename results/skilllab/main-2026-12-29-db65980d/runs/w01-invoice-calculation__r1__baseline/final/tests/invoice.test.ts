import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

describe('calculateInvoice', () => {
  it('calculates a line, taxing the discounted amount', () => {
    const invoice = calculateInvoice([{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }], { taxPercent: 20 });
    const expected = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(invoice).toEqual({ lines: [expected], ...expected });
  });

  it.each([
    [49, 0],
    [50, 1],
    [51, 1],
    [150, 2],
    [250, 3],
  ])('rounds 1%% of %i cents to %i for discount and tax', (cents, rounded) => {
    const base = { unitPriceCents: cents, quantity: 1 };
    expect(calculateInvoice([{ ...base, discountPercent: 1 }], { taxPercent: 0 }).discountCents).toBe(rounded);
    expect(calculateInvoice([base], { taxPercent: 1 }).taxCents).toBe(rounded);
  });

  it('rounds each line, then sums in input order without rounding again', () => {
    const half = { unitPriceCents: 50, quantity: 1 };
    const invoice = calculateInvoice([half, half, line], { taxPercent: 1 });
    expect(invoice.lines.map((l) => l.subtotalCents)).toEqual([50, 50, 100]);
    expect(invoice).toMatchObject({ subtotalCents: 200, discountCents: 0, netCents: 200, taxCents: 3, totalCents: 203 });
  });

  it('accepts the boundary values', () => {
    expect(calculateInvoice([{ unitPriceCents: 0, quantity: 1 }], { taxPercent: 100 }).totalCents).toBe(0);
    expect(calculateInvoice([{ ...line, discountPercent: 100 }], { taxPercent: 100 }).totalCents).toBe(0);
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
    { discountPercent: 1.5 },
    { discountPercent: null as unknown as number },
  ])('rejects an invoice with one bad line: %o', (bad) => {
    expect(() => calculateInvoice([line, { ...line, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ ...line, discountPercent: 5 })];
    Object.freeze(lines);
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([{ ...line, discountPercent: 5 }]);
  });
});
