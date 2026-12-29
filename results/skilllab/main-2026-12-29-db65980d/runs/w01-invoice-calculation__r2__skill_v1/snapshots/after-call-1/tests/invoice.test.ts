import { describe, expect, it } from 'vitest';
import { calculateInvoice, type InvoiceLine } from '../src/index';

const line = (extra: Partial<InvoiceLine> = {}): InvoiceLine => ({
  unitPriceCents: 100,
  quantity: 1,
  ...extra,
});

describe('calculateInvoice', () => {
  it('taxes the discounted amount', () => {
    const result = calculateInvoice(
      [line({ unitPriceCents: 1000, quantity: 3, discountPercent: 10 })],
      { taxPercent: 20 },
    );
    expect(result.lines[0]).toEqual({
      subtotalCents: 3000,
      discountCents: 300,
      netCents: 2700,
      taxCents: 540,
      totalCents: 3240,
    });
  });

  it.each([
    [49, 0],
    [50, 1],
    [51, 1],
    [250, 3],
  ])('rounds 1%% of %i cents half up to %i', (unitPriceCents, expected) => {
    const discounted = calculateInvoice([line({ unitPriceCents, discountPercent: 1 })], { taxPercent: 0 });
    const taxed = calculateInvoice([line({ unitPriceCents })], { taxPercent: 1 });
    expect(discounted.discountCents).toBe(expected);
    expect(taxed.taxCents).toBe(expected);
  });

  it('rounds per line, sums without rounding again, and keeps order', () => {
    const result = calculateInvoice(
      [line({ unitPriceCents: 5 }), line({ unitPriceCents: 15 })],
      { taxPercent: 10 },
    );
    expect(result.lines.map((l) => l.taxCents)).toEqual([1, 2]);
    expect(result).toMatchObject({
      subtotalCents: 20,
      discountCents: 0,
      netCents: 20,
      taxCents: 3,
      totalCents: 23,
    });
  });

  it('returns zeros for no lines', () => {
    expect(calculateInvoice([], { taxPercent: 20 })).toEqual({
      lines: [],
      subtotalCents: 0,
      discountCents: 0,
      netCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts the range limits', () => {
    const result = calculateInvoice(
      [line({ unitPriceCents: 0 }), line({ discountPercent: 100 })],
      { taxPercent: 100 },
    );
    expect(result.totalCents).toBe(0);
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
    { discountPercent: null as unknown as number },
  ])('throws RangeError for a bad line: %o', (bad) => {
    expect(() => calculateInvoice([line(), line(bad)], { taxPercent: 10 })).toThrow(RangeError);
  });

  it.each([-1, 101, 7.5, NaN])('throws RangeError for taxPercent %d, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it('does not change the input', () => {
    const lines = Object.freeze([Object.freeze(line())]) as InvoiceLine[];
    calculateInvoice(lines, Object.freeze({ taxPercent: 10 }));
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 1 }]);
  });
});
