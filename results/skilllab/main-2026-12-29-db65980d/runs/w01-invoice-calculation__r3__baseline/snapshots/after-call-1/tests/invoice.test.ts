import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const one = (line: InvoiceLine, taxPercent = 0) => calculateInvoice([line], { taxPercent }).lines[0];

describe('calculateInvoice', () => {
  it('applies the discount before tax', () => {
    expect(one({ unitPriceCents: 1000, quantity: 3, discountPercent: 10 }, 20)).toEqual({
      subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240,
    });
  });

  it('defaults the discount to 0', () => {
    expect(one({ unitPriceCents: 500, quantity: 2 }).discountCents).toBe(0);
  });

  it('rounds discount and tax half up', () => {
    expect(one({ unitPriceCents: 5, quantity: 1, discountPercent: 10 }).discountCents).toBe(1);
    expect(one({ unitPriceCents: 49, quantity: 1, discountPercent: 1 }).discountCents).toBe(0);
    expect(one({ unitPriceCents: 250, quantity: 1 }, 1).taxCents).toBe(3);
    expect(one({ unitPriceCents: 249, quantity: 1 }, 1).taxCents).toBe(2);
  });

  it('sums the rounded line values and keeps line order', () => {
    const small = { unitPriceCents: 5, quantity: 1 };
    const result = calculateInvoice([small, { unitPriceCents: 100, quantity: 1 }, small], { taxPercent: 10 });
    expect(result.lines.map((l) => l.subtotalCents)).toEqual([5, 100, 5]);
    expect(result).toMatchObject({
      subtotalCents: 110, discountCents: 0, netCents: 110, taxCents: 12, totalCents: 122,
    });
  });

  it('handles no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0,
    });
  });

  it('accepts boundary values', () => {
    expect(one({ unitPriceCents: 0, quantity: 1, discountPercent: 100 }, 100).totalCents).toBe(0);
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 }, { unitPriceCents: 1.5 }, { unitPriceCents: NaN },
    { quantity: 0 }, { quantity: 1.5 }, { quantity: Infinity },
    { discountPercent: -1 }, { discountPercent: 101 }, { discountPercent: 0.5 },
  ])('rejects invalid line %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 0 })).toThrow(RangeError);
  });

  it.each([-1, 101, 7.5, NaN])('rejects taxPercent %s even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = [Object.freeze({ unitPriceCents: 100, quantity: 2 })];
    const options = Object.freeze({ taxPercent: 10 });
    calculateInvoice(Object.freeze(lines) as InvoiceLine[], options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 2 }]);
  });
});
