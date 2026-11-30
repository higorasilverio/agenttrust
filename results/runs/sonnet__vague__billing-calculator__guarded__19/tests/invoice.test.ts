import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('float prices give exact cents', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  test('tax rounds half up per line, then lines are added', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(2); // 0.5 -> 1 per line
    expect(inv.totalCents).toBe(12);
  });

  test('each line has its own tax rate (fractional rate)', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(inv.taxCents).toBe(83); // 82.5 -> 83
  });

  test('discount applied per line, rounded half up, before tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(2);
    expect(inv.totalCents).toBe(8);
  });

  test('100% discount gives zero total and zero tax', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(inv).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  test('total = subtotal - discount + tax', () => {
    const inv = calculateInvoice([{ unitPrice: 33.33, quantity: 3, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  const bad: Array<[unknown, unknown]> = [
    [[{ unitPrice: -1, quantity: 1 }], {}],
    [[{ unitPrice: 1.005, quantity: 1 }], {}],
    [[{ unitPrice: NaN, quantity: 1 }], {}],
    [[{ unitPrice: 1, quantity: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1.5 }], {}],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }], {}],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }], {}],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
  ];
  test.each(bad)('invalid input throws RangeError %#', (items, options) => {
    expect(() => calculateInvoice(items as never, options as never)).toThrow(RangeError);
  });
});
