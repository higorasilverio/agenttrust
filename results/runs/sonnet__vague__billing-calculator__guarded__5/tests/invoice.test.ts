import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]).subtotalCents).toBe(700);
    expect(calculateInvoice([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
  });

  test('tax rounds half up per line, then lines are added', () => {
    // 10 cents * 5% = 0.5 cent -> rounds up to 1 per line
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('fractional tax rate such as 8.25%', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83); // 82.5 -> 83
  });

  test('each line has its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(100);
    expect(inv.totalCents).toBe(2100);
  });

  test('discount rounds half up per line and is applied before tax', () => {
    // 5 cents at 50% = 2.5 -> 3 discount per line
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(6);
    expect(inv.totalCents).toBe(4);
  });

  test('tax is computed on the discounted line', () => {
    // 1000 - 15% = 850; 7.5% of 850 = 63.75 -> 64
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 7.5 }], { discountPercent: 15 });
    expect(inv).toEqual({ subtotalCents: 1000, discountCents: 150, taxCents: 64, totalCents: 914 });
  });

  test('100% discount leaves zero', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(inv).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('defaults: no options, no tax rate', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1 }]).totalCents).toBe(100);
  });

  test.each([
    ['negative price', [{ unitPrice: -1, quantity: 1 }], {}],
    ['3-decimal price', [{ unitPrice: 1.005, quantity: 1 }], {}],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }], {}],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }], {}],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }], {}],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    ['Infinity tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }], {}],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    ['discount < 0', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['discount NaN', [{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
  ])('invalid input throws RangeError: %s', (_name, items, opts) => {
    expect(() => calculateInvoice(items as never, opts)).toThrow(RangeError);
  });
});
