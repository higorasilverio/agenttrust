import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('prices are exact whole cents (SPEC: exact, in whole cents)', () => {
  test('0.1 x 3 sums to exactly 30 cents, not a float artifact', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('every output field is an integer', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('no items gives an all-zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('quantity 0 contributes nothing', () => {
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 0, taxRatePercent: 10 }]);
    expect(invoice).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('default options: no discount and no tax when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 3.33, quantity: 2 }]);
    expect(invoice).toEqual({ subtotalCents: 666, discountCents: 0, taxCents: 0, totalCents: 666 });
  });
});

describe('discount is applied per line before tax (SPEC: discount before tax)', () => {
  test('a 100% discount zeroes the line and its tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 40, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(invoice).toEqual({ subtotalCents: 4000, discountCents: 4000, taxCents: 0, totalCents: 0 });
  });

  test('discount on one line does not affect another line', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 50 },
    );
    // Each line: discount 500, discounted 500, tax 50.
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 1000, taxCents: 100, totalCents: 1100 });
  });
});

describe('each line has its own tax rate (SPEC: each line its own tax rate)', () => {
  test('two lines with different rates are taxed independently', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 150, totalCents: 2150 });
  });

  test('fractional tax rate 8.25% is applied exactly', () => {
    // 1000 cents x 8.25% = 82.5 cents -> rounds half up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 83, totalCents: 1083 });
  });
});

describe('rounding is half up to the cent on each line, then summed (SPEC: rounding)', () => {
  test('a discount of exactly half a cent rounds up', () => {
    // 5 cents x 50% = 2.5 cents -> 3 cents discount, 2 cents left.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  test('a tax of exactly half a cent rounds up', () => {
    // 25 cents x 10% = 2.5 cents -> 3 cents tax.
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice).toEqual({ subtotalCents: 25, discountCents: 0, taxCents: 3, totalCents: 28 });
  });

  test('tax is rounded per line, not once on the total', () => {
    // Per line: 5 cents x 50% = 2.5 -> 3, twice = 6.
    // On the total it would be 10 cents x 50% = 5.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 6, totalCents: 16 });
  });

  test('discount is rounded per line, not once on the total', () => {
    // Per line: 5 cents x 50% = 2.5 -> 3 each, total discount 6.
    // Rounding once on the total would give 10 x 50% = 5.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice.discountCents).toBe(6);
    expect(invoice.totalCents).toBe(4);
  });

  test('a single line discount of 9.9 cents rounds to 10', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.99, quantity: 1 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 99, discountCents: 10, taxCents: 0, totalCents: 89 });
  });
});

describe('invalid input throws RangeError (SPEC: invalid input -> RangeError)', () => {
  test.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with 3 decimals', [{ unitPrice: 10.005, quantity: 1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['null item', [null as unknown as { unitPrice: number; quantity: number }]],
  ])('%s', (_label, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  test.each([
    ['discount above 100', 101],
    ['negative discount', -1],
    ['NaN discount', NaN],
  ])('%s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('items that are not an array throw RangeError', () => {
    expect(() => calculateInvoice('nope' as unknown as [])).toThrow(RangeError);
  });

  test('a result too large to represent exactly throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1 }])).toThrow(RangeError);
  });
});
