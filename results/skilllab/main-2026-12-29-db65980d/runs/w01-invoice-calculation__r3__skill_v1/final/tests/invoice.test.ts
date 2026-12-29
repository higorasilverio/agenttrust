import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

function discountOf(unitPriceCents: number, discountPercent: number): number {
  return calculateInvoice([{ unitPriceCents, quantity: 1, discountPercent }], { taxPercent: 0 }).discountCents;
}

describe('calculateInvoice', () => {
  it('discounts first, then taxes the net', () => {
    const result = calculateInvoice([{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }], { taxPercent: 20 });
    expect(result.lines).toEqual([
      { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 },
    ]);
  });

  it('rounds half a cent up and less than half down', () => {
    expect(discountOf(5, 10)).toBe(1);
    expect(discountOf(49, 1)).toBe(0);
    expect(discountOf(250, 1)).toBe(3);
    expect(calculateInvoice([{ unitPriceCents: 5, quantity: 1 }], { taxPercent: 10 }).taxCents).toBe(1);
  });

  it('rounds per line and sums without rounding again, keeping order', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 5, quantity: 1 }, { unitPriceCents: 5, quantity: 1 }, line],
      { taxPercent: 10 },
    );
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 1, 10]);
    expect(result).toMatchObject({ subtotalCents: 110, discountCents: 0, netCents: 110, taxCents: 12, totalCents: 122 });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 10 })).toEqual({
      lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0,
    });
  });

  it('accepts boundary values', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1 }, { ...line, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(result.totalCents).toBe(0);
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
    { discountPercent: NaN },
  ])('rejects a bad line %o among good ones', (bad) => {
    expect(() => calculateInvoice([line, { ...line, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = Object.freeze([Object.freeze({ ...line })]);
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(lines as InvoiceLine[], options);
    expect(lines).toEqual([line]);
  });
});
