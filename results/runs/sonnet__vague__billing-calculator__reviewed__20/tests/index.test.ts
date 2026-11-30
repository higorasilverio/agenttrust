import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });

  it('rounds half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    const inv = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(2);
  });

  it('applies discount per line before tax', () => {
    const inv = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    // 1005 - round(100.5)=101 -> 904; tax 90.4 -> 90
    expect(inv).toEqual({ subtotalCents: 1005, discountCents: 101, taxCents: 90, totalCents: 994 });
  });

  it('uses per-line tax rates', () => {
    const inv = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 2 },
    ]);
    expect(inv.taxCents).toBe(500);
    expect(inv.totalCents).toBe(30500);
  });

  it('allows 100% discount', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(inv.totalCents).toBe(0);
  });

  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.234, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([ok], { discountPercent: 101 }));
    bad(() => calculateInvoice([ok], { discountPercent: -1 }));
    bad(() => calculateInvoice([ok], { discountPercent: Infinity }));
  });
});
