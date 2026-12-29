import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('discounts before tax', () => {
    const r = calculateInvoice([{ unitPriceCents: 1000, quantity: 2, discountPercent: 10 }], { taxPercent: 20 });
    expect(r.lines).toEqual([
      { subtotalCents: 2000, discountCents: 200, netCents: 1800, taxCents: 360, totalCents: 2160 },
    ]);
  });

  it('rounds discount and tax half up', () => {
    // discount 0.5 -> 1; net 49; tax 24.5 -> 25
    const r = calculateInvoice([{ unitPriceCents: 50, quantity: 1, discountPercent: 1 }], { taxPercent: 50 });
    expect(r.lines[0]).toEqual({ subtotalCents: 50, discountCents: 1, netCents: 49, taxCents: 25, totalCents: 74 });
  });

  it('rounds down below half a cent', () => {
    expect(calculateInvoice([{ unitPriceCents: 49, quantity: 1 }], { taxPercent: 1 }).taxCents).toBe(0);
  });

  it('sums rounded line values', () => {
    const line = { unitPriceCents: 50, quantity: 1 };
    const r = calculateInvoice([line, line, { unitPriceCents: 100, quantity: 1 }], { taxPercent: 1 });
    expect(r.lines.map((l) => l.subtotalCents)).toEqual([50, 50, 100]);
    expect(r).toMatchObject({ subtotalCents: 200, discountCents: 0, netCents: 200, taxCents: 3, totalCents: 203 });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({ lines: [], ...zero });
  });

  it('accepts boundary values', () => {
    const r = calculateInvoice([{ unitPriceCents: 0, quantity: 1, discountPercent: 100 }], { taxPercent: 100 });
    expect(r).toMatchObject(zero);
  });

  it.each([-1, 101, 1.5, NaN])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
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
    const lines = [{ unitPriceCents: 100, quantity: 1 }];
    const options = { taxPercent: 10 };
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 1 }]);
    expect(options).toEqual({ taxPercent: 10 });
  });
});
