import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line = (over: Partial<InvoiceLine> = {}): InvoiceLine => ({ unitPriceCents: 1000, quantity: 1, ...over });

describe('calculateInvoice', () => {
  it('computes line values, taxing the discounted amount', () => {
    const invoice = calculateInvoice([line({ quantity: 3, discountPercent: 10 })], { taxPercent: 20 });
    const expected = { subtotalCents: 3000, discountCents: 300, netCents: 2700, taxCents: 540, totalCents: 3240 };
    expect(invoice).toEqual({ lines: [expected], ...expected });
  });

  it('rounds discount and tax half up', () => {
    // discount 2.5 -> 3, net 22, tax 2.2 -> 2
    const [a] = calculateInvoice([line({ unitPriceCents: 25, discountPercent: 10 })], { taxPercent: 10 }).lines;
    expect(a).toEqual({ subtotalCents: 25, discountCents: 3, netCents: 22, taxCents: 2, totalCents: 24 });
    expect(calculateInvoice([line({ unitPriceCents: 5 })], { taxPercent: 10 }).taxCents).toBe(1);
    expect(calculateInvoice([line({ unitPriceCents: 49 })], { taxPercent: 1 }).taxCents).toBe(0);
  });

  it('sums rounded line values without rounding again, keeping order', () => {
    const invoice = calculateInvoice(
      [line({ unitPriceCents: 5 }), line({ unitPriceCents: 15 })],
      { taxPercent: 10 },
    );
    expect(invoice.lines.map((l) => l.subtotalCents)).toEqual([5, 15]);
    expect(invoice.taxCents).toBe(3); // 1 + 2
    expect(invoice.totalCents).toBe(23);
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [], subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0,
    });
  });

  it('accepts boundary values', () => {
    const invoice = calculateInvoice(
      [line({ unitPriceCents: 0 }), line({ discountPercent: 100 })],
      { taxPercent: 100 },
    );
    expect(invoice.totalCents).toBe(0);
  });

  it.each<Partial<InvoiceLine>>([
    { unitPriceCents: -1 }, { unitPriceCents: 1.5 }, { unitPriceCents: NaN },
    { quantity: 0 }, { quantity: 1.5 }, { quantity: Infinity },
    { discountPercent: -1 }, { discountPercent: 101 }, { discountPercent: 0.5 },
  ])('throws RangeError for a bad line %o', (bad) => {
    expect(() => calculateInvoice([line(), line(bad)], { taxPercent: 10 })).toThrow(RangeError);
  });

  it.each([-1, 101, 7.5, NaN])('throws RangeError for taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = Object.freeze([Object.freeze(line())]) as InvoiceLine[];
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([{ unitPriceCents: 1000, quantity: 1 }]);
  });
});
