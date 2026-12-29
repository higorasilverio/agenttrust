import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };
const valid: InvoiceLine = { unitPriceCents: 100, quantity: 1 };

describe('calculateInvoice', () => {
  it('discounts before tax', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const line = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(result).toEqual({ lines: [line], ...line });
  });

  it('rounds discount and tax half up', () => {
    // discount 0.5 -> 1, then tax on 4 at 50% = 2
    const result = calculateInvoice([{ unitPriceCents: 5, quantity: 1, discountPercent: 10 }], { taxPercent: 50 });
    expect(result).toMatchObject({ discountCents: 1, netCents: 4, taxCents: 2, totalCents: 6 });
  });

  it('rounds less than half a cent down', () => {
    const result = calculateInvoice([{ unitPriceCents: 49, quantity: 1, discountPercent: 1 }], { taxPercent: 1 });
    expect(result).toMatchObject({ discountCents: 0, taxCents: 0 });
  });

  it('sums rounded line values in input order', () => {
    const small = { unitPriceCents: 5, quantity: 1 };
    const result = calculateInvoice([small, small, valid], { taxPercent: 10 });
    expect(result.lines.map((l) => l.subtotalCents)).toEqual([5, 5, 100]);
    expect(result).toMatchObject({ subtotalCents: 110, discountCents: 0, netCents: 110, taxCents: 12, totalCents: 122 });
  });

  it('accepts boundary values', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 0, quantity: 1 }, { ...valid, discountPercent: 100 }],
      { taxPercent: 100 },
    );
    expect(result).toMatchObject({ subtotalCents: 100, discountCents: 100, totalCents: 0 });
  });

  it('handles no lines', () => {
    expect(calculateInvoice([], { taxPercent: 0 })).toEqual({ lines: [], ...zero });
    expect(() => calculateInvoice([], { taxPercent: 101 })).toThrow(RangeError);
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
    { discountPercent: 2.5 },
  ])('rejects a bad line: %o', (bad) => {
    expect(() => calculateInvoice([valid, { ...valid, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it.each([-1, 101, 7.5, NaN])('rejects taxPercent %s', (taxPercent) => {
    expect(() => calculateInvoice([valid], { taxPercent })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ ...valid })];
    Object.freeze(lines);
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([valid]);
  });
});
