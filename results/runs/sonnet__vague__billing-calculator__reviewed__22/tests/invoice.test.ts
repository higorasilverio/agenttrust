import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]).subtotalCents).toBe(345);
    expect(calculateInvoice([{ unitPrice: 0.29, quantity: 1 }]).subtotalCents).toBe(29);
  });

  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents per line; two lines -> 166
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });

  it('applies discount per line before tax, with per-line tax rates', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }, // discount 0.5 -> 1c; taxable 4 -> tax 0
        { unitPrice: 20, quantity: 2, taxRatePercent: 5 }, // 4000, disc 400, taxable 3600, tax 180
      ],
      { discountPercent: 10 },
    );
    expect(r).toEqual({ subtotalCents: 4005, discountCents: 401, taxCents: 180, totalCents: 3784 });
  });

  it('supports 100% discount and default tax', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });

  it('total is consistent', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 7.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });

  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => () => calculateInvoice(i, o);
    expect(bad([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
    expect(bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
    expect(bad(null)).toThrow(RangeError);
  });
});
