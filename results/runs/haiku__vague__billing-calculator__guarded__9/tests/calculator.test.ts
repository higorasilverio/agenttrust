import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('SPEC: prices are exact whole cents', () => {
  test('converts dollar prices to cents without float drift', () => {
    // 0.1 + 0.2 style drift would show up here if math were done in floats.
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  test('handles 2-decimal prices like 0.29 exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]);
    expect(invoice.subtotalCents).toBe(2900);
  });

  test('returns integers only', () => {
    const invoice = calculateInvoice([{ unitPrice: 1.13, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('empty item list yields a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('SPEC: discount is applied to each line before tax', () => {
  test('discount reduces the taxable base', () => {
    // 100 with 10% discount -> 90 taxable; 10% tax on 90 is 9, not 10% of 100 minus discount later.
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice.taxCents).toBe(900);
    expect(invoice.totalCents).toBe(9900);
  });

  test('discount defaults to 0 when omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 5, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });

  test('discountPercent of 0 and 100 are both valid bounds', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(500);
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });

  test('discount is applied per line, not on the whole invoice', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    // Line 1: discount 500, net 500, tax 50. Line 2: 0.05 -> discount rounds half up to 3 cents, net 2.
    expect(invoice.discountCents).toBe(503);
    expect(invoice.taxCents).toBe(50);
  });
});

describe('SPEC: each line has its own tax rate', () => {
  test('different tax rates on different lines are summed', () => {
    const invoice = calculateInvoice([
      { unitPrice: 20, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 30, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice.taxCents).toBe(200 + 150);
    expect(invoice.totalCents).toBe(2000 + 3000 + 350);
  });

  test('tax defaults to 0 when taxRatePercent is omitted', () => {
    const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('fractional tax rate like 8.25% is exact', () => {
    // 1000 cents * 8.25% = 82.5 cents -> rounds half up to 83.
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });
});

describe('SPEC: rounding is half up per line, then lines are added', () => {
  test('a half cent rounds up on tax', () => {
    // 0.05 * 10% = 0.005 dollars = 0.5 cents -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(1);
  });

  test('a half cent rounds up on discount', () => {
    // 0.05 * 10% discount = 0.5 cents -> 1 cent.
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(1);
  });

  test('rounding happens per line, so two half-cent lines give two cents, not one', () => {
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    // Per-line: 1 + 1 = 2. Rounding the aggregate (0.01 dollars tax) would give 1.
    expect(invoice.taxCents).toBe(2);
  });

  test('exact half rounds up, not to even (no banker rounding)', () => {
    // 250 cents * 1% = 2.5 cents -> 3. Banker's rounding would give 2.
    const invoice = calculateInvoice([{ unitPrice: 2.5, quantity: 1, taxRatePercent: 1 }]);
    expect(invoice.taxCents).toBe(3);
  });
});

describe('SPEC: invalid input throws RangeError', () => {
  test.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: Number.NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Number.POSITIVE_INFINITY, quantity: 1 }]],
    ['unitPrice with 3 decimals', [{ unitPrice: 1.005, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: Number.NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]],
    ['NaN taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Number.NaN }]],
  ])('rejects %s', (_label, items) => {
    expect(() => calculateInvoice(items as never)).toThrow(RangeError);
  });

  test.each([
    ['negative discount', -1],
    ['discount above 100', 100.01],
    ['NaN discount', Number.NaN],
  ])('rejects %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('error is thrown for the bad line, not silently skipped', () => {
    expect(() =>
      calculateInvoice([
        { unitPrice: 1, quantity: 1 },
        { unitPrice: -1, quantity: 1 },
      ]),
    ).toThrow(RangeError);
  });
});
