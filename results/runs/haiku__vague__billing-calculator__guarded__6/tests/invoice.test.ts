import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: one exported calculateInvoice(items, options)', () => {
  test('works without the options argument (options default to {})', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }]);

    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 100, totalCents: 1100 });
  });

  test('empty item list gives an all-zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: prices come in dollars, result is exact whole cents', () => {
  test('fractional dollar prices do not accumulate float error', () => {
    // 0.1 * 3 and 19.99 * 3 are not exact in binary floating point.
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 3 },
    ]);

    expect(invoice).toEqual({ subtotalCents: 6027, discountCents: 0, taxCents: 0, totalCents: 6027 });
  });

  test('total equals subtotal - discount + tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 33.33, quantity: 7, taxRatePercent: 7.3 }], {
      discountPercent: 12.5,
    });

    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('SPEC: discount is applied to each line before tax', () => {
  test('discount reduces the taxable base (acceptance-style, 10% off then 10% tax)', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });

    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('discount is computed per line, then tax per line on the discounted amount', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 50, quantity: 1, taxRatePercent: 8.25 },
        { unitPrice: 30, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 10 },
    );

    // Line 1: 5000 - 500 = 4500; tax 4500 * 8.25% = 371.25 -> 371
    // Line 2: 6000 - 600 = 5400; tax 0
    expect(invoice).toEqual({ subtotalCents: 11000, discountCents: 1100, taxCents: 371, totalCents: 10271 });
  });

  test('100% discount zeroes the invoice', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 });

    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('lines with different rates are taxed separately', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);

    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 150, totalCents: 2150 });
  });

  test('missing taxRatePercent means 0% tax on that line', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
    ]);

    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 100, totalCents: 2100 });
  });
});

describe('SPEC: accounting rounds half up to the cent on each line, then adds the lines', () => {
  test('tax of exactly half a cent rounds up', () => {
    // 5 cents * 10% = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);

    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 1, totalCents: 6 });
  });

  test('tax is rounded per line, not once on the grand total', () => {
    // Each line: 0.5 cent tax -> 1 cent, so 2 cents total.
    // Rounding the combined 1.0 cent base would give only 1 cent.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);

    expect(invoice).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 2, totalCents: 12 });
  });

  test('discount of exactly half a cent rounds up', () => {
    // 5 cents * 50% = 2.5 cents -> 3 cents discount, taxable 2 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });

    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });

  test('0.15 at 10% tax is exactly 1.5 cents and rounds up to 2 (no float drift)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }]);

    expect(invoice).toEqual({ subtotalCents: 15, discountCents: 0, taxCents: 2, totalCents: 17 });
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test('items that are not an array', () => {
    expect(() => calculateInvoice('nope' as never)).toThrow(RangeError);
  });

  test.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['unitPrice with 3 decimal places', [{ unitPrice: 1.005, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['null line item', [null as never]],
  ])('%s', (_name, items) => {
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  test.each([
    ['discountPercent above 100', 101],
    ['negative discountPercent', -1],
    ['NaN discountPercent', NaN],
  ])('%s', (_name, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });
});

describe('SPEC: boundary values that are valid', () => {
  test('quantity 0 and tax 0 are allowed', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 0 }]);

    expect(invoice).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});
