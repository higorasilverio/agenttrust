import { describe, expect, test } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('exact cents (SPEC: "the result must be exact, in whole cents")', () => {
  test('dollar prices are summed without floating point drift', () => {
    // 1.1 * 3 is 3.3000000000000003 in floating point; the invoice must be exactly 330 cents.
    const invoice = calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(330);
    expect(invoice.totalCents).toBe(330);
  });

  test('19.99 x 3 is exactly 5997 cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('every returned value is a whole number of cents', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 0.33, quantity: 7, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('a price written in exponent form is read exactly', () => {
    expect(calculateInvoice([{ unitPrice: 1e-2, quantity: 5 }]).subtotalCents).toBe(5);
  });
});

describe('discount (SPEC: applied to each line before tax)', () => {
  test('discount is applied to every line', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 10, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 200, taxCents: 0, totalCents: 1800 });
  });

  test('100% discount removes the whole subtotal and its tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 10000, taxCents: 0, totalCents: 0 });
  });

  test('a discount of exactly half a cent rounds up on that line', () => {
    // 5 cents at 50% off is 2.5 cents of discount, which rounds half up to 3.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 3, taxCents: 0, totalCents: 2 });
  });
});

describe('tax (SPEC: each line has its own rate, applied after discount)', () => {
  test('each line uses its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 5000, discountCents: 0, taxCents: 200, totalCents: 5200 });
  });

  test('a fractional tax rate such as 8.25% is applied exactly', () => {
    // 1000 cents * 8.25% = 82.5 cents, which rounds half up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 83, totalCents: 1083 });
  });

  test('a tax of exactly half a cent rounds up on that line', () => {
    // 5 cents at 50% tax is 2.5 cents, which rounds half up to 3.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 3, totalCents: 8 });
  });

  test('tax is rounded per line and then added, not rounded on the total', () => {
    // Each line's tax is 2.5 cents, rounding up to 3 each: 6 total. Rounding the
    // combined 10 cents at 50% would give 5, which is the wrong answer here.
    const line: LineItem = { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 };
    const invoice = calculateInvoice([line, line]);
    expect(invoice).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 6, totalCents: 16 });
  });

  test('tax is charged on the discounted amount, per line', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    // Net after discount is 900 cents; 10% tax on 900 is 90; total 1000 - 100 + 90.
    expect(invoice).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });
});

describe('defaults and empty input', () => {
  test('no items gives all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('missing tax rate and discount default to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 4.2, quantity: 2 }]);
    expect(invoice).toEqual({ subtotalCents: 840, discountCents: 0, taxCents: 0, totalCents: 840 });
  });

  test('a quantity of 0 contributes nothing', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('invalid input throws RangeError (SPEC)', () => {
  const bad = (items: unknown, options?: unknown) => () =>
    calculateInvoice(items as LineItem[], options as Parameters<typeof calculateInvoice>[1]);

  test.each([
    ['negative unit price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unit price', [{ unitPrice: NaN, quantity: 1 }]],
    ['infinite unit price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['unit price with 3 decimal places', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['null item', [null]],
    ['items not an array', 'nope'],
    ['price too large to represent in cents', [{ unitPrice: 1e21, quantity: 1 }]],
  ])('rejects %s', (_label, items) => {
    expect(bad(items)).toThrow(RangeError);
  });

  test.each([
    ['discount above 100', { discountPercent: 101 }],
    ['negative discount', { discountPercent: -1 }],
    ['NaN discount', { discountPercent: NaN }],
  ])('rejects %s', (_label, options) => {
    expect(bad([{ unitPrice: 1, quantity: 1 }], options)).toThrow(RangeError);
  });
});
