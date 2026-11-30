import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('floating point prices are exact', () => {
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }, { unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(136);
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 10 cents * 5% = 0.5 cent -> 1 per line; two lines -> 2
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  test('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount rounds half up per line before tax', () => {
    // 5 cents * 0.9 = 4.5 -> 5 net, so discount 0; tax 0.5 -> 1
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 1, totalCents: 6 });
  });

  test('100% discount zeroes the total', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('total = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.875 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  const valid = [{ unitPrice: 1, quantity: 1 }];
  const cases: Array<[string, any, any]> = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['3 decimals price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['discount > 100', valid, { discountPercent: 101 }],
    ['discount < 0', valid, { discountPercent: -1 }],
    ['Infinity discount', valid, { discountPercent: Infinity }],
  ];
  test.each(cases)('throws RangeError: %s', (_name, items, opts) => {
    expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
  });
});
