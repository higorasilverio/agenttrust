import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('rounds tax half up per line', () => {
    // 1.00 * 8.25% = 8.25c -> 8 ; 0.10 * 5% = 0.5c -> 1
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(9);
    expect(r.totalCents).toBe(110 + 9);
  });

  it('applies discount per line before tax with rounding', () => {
    // 5c with 10% off is 4.5c -> discounted line rounds half up to 5c, per line
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(10);
  });

  it('taxes the discounted amount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });

  it('supports 100% discount and fractional percents', () => {
    const full = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(full.totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 }).discountCents).toBe(125);
  });

  it('throws RangeError on invalid input', () => {
    const bad = (i: any, o?: any) => expect(() => calculateInvoice(i, o)).toThrow(RangeError);
    bad([{ unitPrice: -1, quantity: 1 }]);
    bad([{ unitPrice: 1.005, quantity: 1 }]);
    bad([{ unitPrice: NaN, quantity: 1 }]);
    bad([{ unitPrice: 1, quantity: -1 }]);
    bad([{ unitPrice: 1, quantity: 1.5 }]);
    bad([{ unitPrice: 1, quantity: Infinity }]);
    bad([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }]);
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 });
    bad([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 });
    bad(null);
  });
});
