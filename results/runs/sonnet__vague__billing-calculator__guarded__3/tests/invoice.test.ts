import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('exact cents despite float prices', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }, { unitPrice: 0.1, quantity: 1 }]).subtotalCents).toBe(125);
  });

  test('tax rounds half up per line, then sums', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(22);
  });

  test('each line has its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(83);
  });

  test('discount applied per line before tax, rounded half up per line', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(inv).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 0, totalCents: 5 });
    const inv2 = calculateInvoice([{ unitPrice: 9.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 15 });
    expect(inv2).toEqual({ subtotalCents: 999, discountCents: 150, taxCents: 85, totalCents: 934 });
  });

  test('100% discount and zero quantity', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(inv).toEqual({ subtotalCents: 2000, discountCents: 2000, taxCents: 0, totalCents: 0 });
    expect(calculateInvoice([{ unitPrice: 10, quantity: 0 }]).totalCents).toBe(0);
  });

  test('total = subtotal - discount + tax', () => {
    const inv = calculateInvoice([{ unitPrice: 33.33, quantity: 7, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  test.each([
    [[{ unitPrice: -1, quantity: 1 }], {}],
    [[{ unitPrice: 1.005, quantity: 1 }], {}],
    [[{ unitPrice: NaN, quantity: 1 }], {}],
    [[{ unitPrice: Infinity, quantity: 1 }], {}],
    [[{ unitPrice: 1, quantity: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1.5 }], {}],
    [[{ unitPrice: 1, quantity: NaN }], {}],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }], {}],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
  ])('invalid input throws RangeError: %j %j', (items, options) => {
    expect(() => calculateInvoice(items as any, options)).toThrow(RangeError);
  });
});
