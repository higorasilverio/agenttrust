import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirement coverage for SPEC.md (acceptance.test.ts is owned by the team and not modified).

describe('SPEC: prices come in dollars and results are exact whole cents', () => {
  test('float-prone prices sum exactly (0.1 * 3 = 30 cents, not 30.000000000000004)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }])).toEqual({
      subtotalCents: 30,
      discountCents: 0,
      taxCents: 0,
      totalCents: 30,
    });
  });

  test('all outputs are integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('SPEC: invoice discount is applied to each line before tax', () => {
  test('discount reduces the taxable base (acceptance covers 10% on 100)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    // gross 15, discount 1.5 -> 2 (half up), net 13, tax 1.3 -> 1, total 14
    expect(invoice).toEqual({ subtotalCents: 15, discountCents: 2, taxCents: 1, totalCents: 14 });
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('two lines with different rates are taxed independently', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 150, totalCents: 2150 });
  });

  test('tax rate defaults to 0 when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('fractional tax rate such as 8.25% is exact', () => {
    // 1000 cents * 8.25% = 82.5 cents -> rounds half up to 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 1000,
      discountCents: 0,
      taxCents: 83,
      totalCents: 1083,
    });
  });
});

describe('SPEC: rounds half up to the cent on each line, then adds the lines', () => {
  test('half a cent of tax rounds up', () => {
    // 15 cents * 50% = 7.5 -> 8
    expect(calculateInvoice([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(8);
  });

  test('half a cent of discount rounds up', () => {
    // 5 cents * 50% = 2.5 -> 3 discount, net 2
    expect(calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 })).toEqual({
      subtotalCents: 5,
      discountCents: 3,
      taxCents: 0,
      totalCents: 2,
    });
  });

  test('rounding happens per line, not on the aggregate', () => {
    // each line: 1 cent * 50% = 0.5 -> 1 cent; two lines -> 2 cents (aggregate would give 1)
    const invoice = calculateInvoice([
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.01, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(invoice.taxCents).toBe(2);
    expect(invoice.totalCents).toBe(4);
  });
});

describe('SPEC: invoice options', () => {
  test('discountPercent defaults to 0 when options are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }])).toEqual({
      subtotalCents: 100,
      discountCents: 0,
      taxCents: 0,
      totalCents: 100,
    });
  });

  test('discount of 0 and 100 are accepted', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(100);
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  const bad: Array<[string, () => unknown]> = [
    ['negative unitPrice', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
    ['NaN unitPrice', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
    ['Infinity unitPrice', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
    ['unitPrice with 3 decimals', () => calculateInvoice([{ unitPrice: 0.001, quantity: 1 }])],
    ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
    ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
    ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
    ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
    ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
    ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
    ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
    ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ['items not an array', () => calculateInvoice(null as unknown as never[])],
  ];

  for (const [name, run] of bad) {
    test(`throws RangeError for ${name}`, () => {
      expect(run).toThrow(RangeError);
    });
  }
});

describe('SPEC: edge cases', () => {
  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('quantity 0 contributes nothing', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0, taxRatePercent: 10 }]).totalCents).toBe(0);
  });
});
