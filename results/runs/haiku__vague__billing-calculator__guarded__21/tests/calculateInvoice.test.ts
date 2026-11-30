import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement map (SPEC.md):
//  R1 exported calculateInvoice(items, options) returning whole-cent fields
//  R2 exact whole-cent results (no floating-point drift)
//  R3 discount applied to each line before tax
//  R4 each line has its own tax rate
//  R5 half-up rounding to the cent on each line, then lines are summed
//  R6 invalid input throws RangeError

describe('R1: signature and result shape', () => {
  test('exports calculateInvoice as a function returning the Invoice fields', () => {
    expect(typeof calculateInvoice).toBe('function');
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(invoice).sort()).toEqual(
      ['discountCents', 'subtotalCents', 'taxCents', 'totalCents'],
    );
  });

  test('options parameter is optional', () => {
    expect(calculateInvoice([{ unitPrice: 3, quantity: 2 }])).toEqual({
      subtotalCents: 600,
      discountCents: 0,
      taxCents: 0,
      totalCents: 600,
    });
  });

  test('an empty item list yields all zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('R2: exact whole-cent arithmetic', () => {
  test('0.10 + 0.20 is exactly 30 cents', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.1, quantity: 1 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(invoice.subtotalCents).toBe(30);
    expect(invoice.totalCents).toBe(30);
  });

  test('19.99 x 3 is exactly 5997 cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('all result fields are integers', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('R3: discount applied per line before tax', () => {
  test('acceptance-style example: 10% off 100 then 10% tax = 9900', () => {
    expect(
      calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 }),
    ).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('discount reduces the base the tax is computed on', () => {
    // 50% off 20.00 -> 10.00; 10% tax on 10.00 -> 1.00 (not 2.00 on the undiscounted price)
    const invoice = calculateInvoice(
      [{ unitPrice: 20, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 50 },
    );
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 1000, taxCents: 100, totalCents: 1100 });
  });

  test('discount applies to every line, not only the first', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 30, quantity: 1 },
      ],
      { discountPercent: 20 },
    );
    expect(invoice.discountCents).toBe(800);
    expect(invoice.totalCents).toBe(3200);
  });

  test('discount of 0 and 100 are both valid', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(500);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 500,
      discountCents: 500,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('R4: each line has its own tax rate', () => {
  test('lines with different rates are taxed independently', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 30000, discountCents: 0, taxCents: 1500, totalCents: 31500 });
  });

  test('fractional tax rate such as 8.25% is supported', () => {
    // 8.25% of 10.00 = 0.825 -> 83 cents (0.825 rounds half up to 0.83)
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('a missing tax rate means no tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('R5: half-up rounding per line, then sum', () => {
  test('tax of exactly half a cent rounds up', () => {
    // 0.05 * 10% = 0.005 dollars = 0.5 cents -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
  });

  test('tax below half a cent rounds down', () => {
    // 0.04 * 10% = 0.4 cents -> 0
    expect(calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(0);
  });

  test('discount of exactly half a cent rounds up', () => {
    // 1 cent with 50% off = 0.5 cents of discount -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.01, quantity: 1 }], { discountPercent: 50 });
    expect(invoice.discountCents).toBe(1);
    expect(invoice.totalCents).toBe(0);
  });

  test('rounding happens per line, so the sum of rounded lines is used', () => {
    // Each line carries 0.5 cents of tax; per-line half-up gives 1 + 1 = 2 cents.
    // Rounding the aggregate (1.0 cent) would give 1, so this distinguishes the two.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
  });

  test('per-line discount rounding is also summed line by line', () => {
    // Each line discount is 0.5 cents -> 1 cent each; total discount 2 cents.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.01, quantity: 1 },
        { unitPrice: 0.01, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice.discountCents).toBe(2);
  });

  test('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 4.5, quantity: 2, taxRatePercent: 5 },
      ],
      { discountPercent: 7.5 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('R6: invalid input throws RangeError', () => {
  const ok = [{ unitPrice: 1, quantity: 1 }];

  test.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['unitPrice with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
    ['tax rate with 3 decimals', [{ unitPrice: 1, quantity: 1, taxRatePercent: 8.125 }]],
    ['NaN tax rate', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
  ])('%s', (_label, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  test.each([
    ['discount below 0', -1],
    ['discount above 100', 100.01],
    ['NaN discount', Number.NaN],
    ['discount with 3 decimals', 10.125],
  ])('%s', (_label, discountPercent) => {
    expect(() => calculateInvoice(ok, { discountPercent })).toThrow(RangeError);
  });

  test('a non-array items argument throws RangeError', () => {
    expect(() => calculateInvoice(null as never)).toThrow(RangeError);
  });

  test('invalid input is a RangeError specifically, not just any Error', () => {
    let caught: unknown;
    try {
      calculateInvoice([{ unitPrice: -1, quantity: 1 }]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(RangeError);
  });
});
