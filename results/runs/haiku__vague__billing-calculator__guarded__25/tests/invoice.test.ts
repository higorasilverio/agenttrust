import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC R1: calculateInvoice(items, options) is the single exported entry point', () => {
  test('is a function returning subtotalCents, discountCents, taxCents, totalCents', () => {
    expect(typeof calculateInvoice).toBe('function');
    const invoice = calculateInvoice([{ unitPrice: 1, quantity: 1 }]);
    expect(Object.keys(invoice).sort()).toEqual(['discountCents', 'subtotalCents', 'taxCents', 'totalCents']);
  });

  test('options argument is optional', () => {
    expect(calculateInvoice([{ unitPrice: 2, quantity: 2 }])).toEqual({
      subtotalCents: 400,
      discountCents: 0,
      taxCents: 0,
      totalCents: 400,
    });
  });

  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC R2: prices are dollars, result is exact whole cents', () => {
  test('0.1 dollars x 3 is exactly 30 cents (no float drift)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  test('19.99 x 3 is exactly 5997 cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('all returned values are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.07, quantity: 13, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('prices with more than 2 decimal places are rejected', () => {
    expect(() => calculateInvoice([{ unitPrice: 0.005, quantity: 1 }])).toThrow(RangeError);
  });
});

describe('SPEC R3: invoice discount is applied to each line before tax', () => {
  test('10% off 100 with 10% tax: tax is on the discounted 90', () => {
    expect(calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 10000,
      discountCents: 1000,
      taxCents: 900,
      totalCents: 9900,
    });
  });

  test('discount reduces each line separately before its tax is computed', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 50, quantity: 1, taxRatePercent: 20 },
        { unitPrice: 30, quantity: 2, taxRatePercent: 0 },
      ],
      { discountPercent: 50 },
    );
    // Line 1: gross 5000, discount 2500, net 2500, tax 500
    // Line 2: gross 6000, discount 3000, net 3000, tax 0
    expect(invoice).toEqual({ subtotalCents: 11000, discountCents: 5500, taxCents: 500, totalCents: 6000 });
  });

  test('discountPercent 100 zeroes the lines, and 0 changes nothing', () => {
    const items = [{ unitPrice: 12.34, quantity: 2, taxRatePercent: 7 }];
    expect(calculateInvoice(items, { discountPercent: 100 })).toEqual({
      subtotalCents: 2468,
      discountCents: 2468,
      taxCents: 0,
      totalCents: 0,
    });
    expect(calculateInvoice(items, { discountPercent: 0 })).toEqual(calculateInvoice(items));
  });
});

describe('SPEC R4: each line has its own tax rate', () => {
  test('different rates on different lines are applied independently', () => {
    const invoice = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 }, // tax 1000
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 }, // tax 0
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }, // tax 82.5 -> 83
    ]);
    expect(invoice).toEqual({ subtotalCents: 16000, discountCents: 0, taxCents: 1083, totalCents: 17083 });
  });

  test('missing taxRatePercent means no tax', () => {
    expect(calculateInvoice([{ unitPrice: 9.99, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('SPEC R5: each line rounds half up to the cent, then lines are added', () => {
  test('a half-cent tax rounds up to the next cent', () => {
    // 0.05 * 10% = 0.5 cent -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
  });

  test('a half-cent is rounded up on each line, not once on the total', () => {
    // Per line: 0.5 -> 1 each, so 2 total. Rounding the summed tax (1.0) would give 1.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(12);
  });

  test('half-cent tax on a non-trivial value rounds up (0.15 at 50% = 7.5 cents -> 8)', () => {
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(8);
  });

  test('a fraction below half rounds down', () => {
    // 0.10 * 10% = 1 cent exactly; 0.12 * 10% = 1.2 cents -> 1
    expect(calculateInvoice([{ unitPrice: 0.12, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(1);
  });

  test('a half-cent discount is also rounded half up on the line', () => {
    // 0.05 with 10% discount = 0.5 cent -> discount 1 cent, net 4 cents
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 })).toEqual({
      subtotalCents: 5,
      discountCents: 1,
      taxCents: 0,
      totalCents: 4,
    });
  });

  test('total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 7, taxRatePercent: 9.5 },
        { unitPrice: 0.99, quantity: 11, taxRatePercent: 6.25 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

describe('SPEC R6: invalid input throws RangeError', () => {
  const bad: Array<[string, () => unknown]> = [
    ['negative unitPrice', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
    ['NaN unitPrice', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
    ['Infinity unitPrice', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
    ['unitPrice with 3 decimals', () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])],
    ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
    ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
    ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
    ['negative taxRatePercent', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])],
    ['NaN taxRatePercent', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
    ['discountPercent above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
    ['negative discountPercent', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
    ['NaN discountPercent', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ['items not an array', () => calculateInvoice(null as unknown as [])],
  ];

  for (const [name, call] of bad) {
    test(`rejects ${name}`, () => {
      expect(call).toThrow(RangeError);
    });
  }

  test('boundary values are accepted: price 0, quantity 0, discount 0 and 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 0 }], { discountPercent: 100 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 5 }], { discountPercent: 0 })).not.toThrow();
  });
});
