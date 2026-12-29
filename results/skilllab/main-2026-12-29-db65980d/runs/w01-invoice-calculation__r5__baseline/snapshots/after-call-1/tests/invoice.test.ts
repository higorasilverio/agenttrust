import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

const zero = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

describe('calculateInvoice', () => {
  it('taxes the discounted amount', () => {
    const result = calculateInvoice(
      [{ unitPriceCents: 1000, quantity: 2, discountPercent: 10 }],
      { taxPercent: 20 },
    );
    const line = { subtotalCents: 2000, discountCents: 200, netCents: 1800, taxCents: 360, totalCents: 2160 };
    expect(result).toEqual({ lines: [line], ...line });
  });

  it('rounds half up for discount and tax', () => {
    // discount 0.5 -> 1; net 4, tax 0.4 -> 0
    expect(
      calculateInvoice([{ unitPriceCents: 5, quantity: 1, discountPercent: 10 }], { taxPercent: 10 }),
    ).toMatchObject({ discountCents: 1, netCents: 4, taxCents: 0 });
    // tax 0.5 -> 1
    expect(calculateInvoice([{ unitPriceCents: 5, quantity: 1 }], { taxPercent: 10 }).taxCents).toBe(1);
    // tax 0.49 -> 0
    expect(calculateInvoice([{ unitPriceCents: 49, quantity: 1 }], { taxPercent: 1 }).taxCents).toBe(0);
  });

  it('sums rounded line values in input order', () => {
    const result = calculateInvoice(
      [
        { unitPriceCents: 5, quantity: 1 },
        { unitPriceCents: 15, quantity: 1 },
      ],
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
    expect(calculateInvoice([], { taxPercent: 0 })).toEqual({ lines: [], ...zero });
  });

  it.each([-1, 101, 1.5, NaN])('rejects taxPercent %s, even with no lines', (taxPercent) => {
    expect(() => calculateInvoice([], { taxPercent })).toThrow(RangeError);
  });

  it.each([
    { unitPriceCents: -1 },
    { unitPriceCents: 1.5 },
    { quantity: 0 },
    { quantity: 1.5 },
    { discountPercent: -1 },
    { discountPercent: 101 },
    { discountPercent: 2.5 },
  ])('rejects an invalid line: %o', (bad) => {
    const good = { unitPriceCents: 100, quantity: 1 };
    expect(() => calculateInvoice([good, { ...good, ...bad }], { taxPercent: 10 })).toThrow(RangeError);
  });

  it('accepts boundary values', () => {
    expect(
      calculateInvoice([{ unitPriceCents: 0, quantity: 1, discountPercent: 100 }], { taxPercent: 100 }).totalCents,
    ).toBe(0);
  });

  it('does not change the input', () => {
    const lines = [{ unitPriceCents: 100, quantity: 3 }];
    const options = { taxPercent: 7 };
    calculateInvoice(lines, options);
    expect(lines).toEqual([{ unitPriceCents: 100, quantity: 3 }]);
    expect(options).toEqual({ taxPercent: 7 });
  });
});
