import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices (19.99 * 3, 0.07 * 3)', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
  });

  test('tax rounds half up per line, then lines are summed', () => {
    // 0.5% of 101c = 0.505c -> 1c per line
    const inv = calculateInvoice([
      { unitPrice: 1.01, quantity: 1, taxRatePercent: 0.5 },
      { unitPrice: 1.01, quantity: 1, taxRatePercent: 0.5 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(204);
  });

  test('half-up boundary with fractional rate (8.25%)', () => {
    // 1000c * 8.25% = 82.5c -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  test('each line has its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(inv.taxCents).toBe(100);
  });

  test('discount is rounded half up per line and applied before tax', () => {
    // 5c * 10% = 0.5c -> 1c per line
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(inv).toEqual({ subtotalCents: 10, discountCents: 2, taxCents: 0, totalCents: 8 });
  });

  test('tax is computed on the discounted line amount', () => {
    // 9999c: discount 999.9 -> 1000; net 8999; tax 899.9 -> 900
    const inv = calculateInvoice([{ unitPrice: 99.99, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(inv).toEqual({ subtotalCents: 9999, discountCents: 1000, taxCents: 900, totalCents: 9899 });
  });

  test('100% discount and empty invoice', () => {
    expect(
      calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 }),
    ).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('invalid input throws RangeError', () => {
    const bad = (items: any, opts?: any) => () => calculateInvoice(items, opts);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
