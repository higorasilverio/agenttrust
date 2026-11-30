import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('computes simple line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 10 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 300,
      totalCents: 3300,
    });
  });

  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });

  it('rounds half up per line, then sums', () => {
    // each line: 10c * 5% = 0.5c -> 1c; summed = 2c (rounding the sum would give 1c)
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(22);
  });

  it('rounds exact half cents up', () => {
    // 1000c * 8.25% = 82.5 -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
    // 50c * 8.25% = 4.125 -> 4
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(4);
  });

  it('applies discount per line before tax, rounding each', () => {
    // base 1005c, 10% -> 100.5 -> 101 discount, net 904, tax 90.4 -> 90
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 90, totalCents: 994 });
  });

  it('sums per-line discounts rather than discounting the sum', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(2);
    expect(r.totalCents).toBe(8);
  });

  it('supports 100% discount and different tax rates per line', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
    const m = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(m.taxCents).toBe(15);
  });

  it('allows zero quantity', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }),
      () => calculateInvoice(null as never),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
