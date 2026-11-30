import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  test('exact cents despite float prices', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 1.15, quantity: 100 },
    ]);
    expect(r.subtotalCents).toBe(30 + 11500);
  });

  test('rounds half up per line, then sums the lines', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }));
    expect(calculateInvoice(items).taxCents).toBe(3); // 0.5c -> 1c per line
  });

  test('rounding boundaries for tax', () => {
    expect(calculateInvoice([{ unitPrice: 0.06, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(0); // 0.495c
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(1); // 0.825c
  });

  test('each line has its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
    expect(r.totalCents).toBe(3150);
  });

  test('discount is rounded per line and applied before tax', () => {
    const line = { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 };
    const r = calculateInvoice([line, line], { discountPercent: 50 });
    // discount 2.5c -> 3c per line; net 2c; tax 0.2c -> 0
    expect(r).toEqual({ subtotalCents: 10, discountCents: 6, taxCents: 0, totalCents: 4 });
  });

  test('100% discount and empty invoice', () => {
    const full = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(full.totalCents).toBe(0);
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('invalid input throws RangeError', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }));
  });
});
