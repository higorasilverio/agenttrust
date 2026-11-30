import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: subtotal in exact cents', () => {
  it('returns all zeros for an empty invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('multiplies unit price by quantity in whole cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('avoids floating point drift (0.1 * 3 is exactly 30 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  it('handles prices that are not exact in binary (1.15 is 115 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]);
    expect(invoice.subtotalCents).toBe(115);
    expect(invoice.totalCents).toBe(115);
  });

  it('sums the subtotal across several lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 2.5, quantity: 2 },
      { unitPrice: 0.99, quantity: 4 },
    ]);
    expect(invoice.subtotalCents).toBe(500 + 396);
    expect(invoice.totalCents).toBe(896);
  });
});

describe('calculateInvoice: invoice discount', () => {
  it('applies the discount percentage to each line', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 10 });
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 0,
      totalCents: 900,
    });
  });

  it('applies no discount by default', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 2 }]);
    expect(invoice.discountCents).toBe(0);
    expect(invoice.totalCents).toBe(1000);
  });

  it('rounds the line discount half up to the cent', () => {
    // 25 cents at 10% is 2.5 cents, which rounds up to 3 cents.
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(3);
    expect(invoice.totalCents).toBe(22);
  });

  it('allows a 100% discount, leaving a zero total', () => {
    const invoice = calculateInvoice([{ unitPrice: 12.34, quantity: 1 }], { discountPercent: 100 });
    expect(invoice.discountCents).toBe(1234);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('calculateInvoice: per-line tax', () => {
  it('applies no tax by default', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  it('applies each line tax rate to that line', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83, // 82.5 cents rounds half up
      totalCents: 1083,
    });
  });

  it('computes tax on the discounted line, not the gross line', () => {
    // Line is 25 cents. Discount 10% is 2.5 cents, rounds to 3 -> net 22.
    // Tax 10% of 22 is 2.2, rounds to 2. Taxing the gross 25 would give 3.
    const invoice = calculateInvoice(
      [{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(3);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(24);
  });

  it('rounds tax per line before adding the lines together', () => {
    // Each line's tax is 0.5 cents, which rounds up to 1 cent on each line.
    // Rounding the summed tax (1.0 cent) would give 1 cent in total instead.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });
});

describe('calculateInvoice: exact rounding', () => {
  it('matches exact half-up tax for one-decimal rates across many amounts', () => {
    // Exact reference: tax = round_half_up(cents * rateTenths / 1000), in integers.
    const exactHalfUp = (numerator: bigint, denominator: bigint) =>
      (2n * numerator + denominator) / (2n * denominator);

    for (let rateTenths = 1; rateTenths <= 1000; rateTenths++) {
      const rate = rateTenths / 10;
      for (let cents = 1; cents <= 2000; cents++) {
        const expected = Number(
          exactHalfUp(BigInt(cents) * BigInt(rateTenths), 1000n),
        );
        const invoice = calculateInvoice([
          { unitPrice: cents / 100, quantity: 1, taxRatePercent: rate },
        ]);
        if (invoice.taxCents !== expected) {
          throw new Error(
            `cents=${cents} rate=${rate}: got ${invoice.taxCents}, expected ${expected}`,
          );
        }
      }
    }
  });
});

describe('calculateInvoice: input validation', () => {
  it.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with more than 2 decimals', [{ unitPrice: 19.999, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
  ])('throws RangeError for %s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', NaN],
  ])('throws RangeError for %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(
      RangeError,
    );
  });

  it('accepts the boundary values', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 0, quantity: 0, taxRatePercent: 0 }], {
        discountPercent: 100,
      }),
    ).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
  });
});
