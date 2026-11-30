import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('is exact for float-problematic prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds tax half up per line', () => {
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(8);
    const line = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 };
    expect(calculateInvoice([line]).taxCents).toBe(1);
    expect(calculateInvoice([line, line]).taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 91, totalCents: 996 });
  });
  it('supports fractional rates like 8.875', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(89);
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: Infinity }));
  });
});
