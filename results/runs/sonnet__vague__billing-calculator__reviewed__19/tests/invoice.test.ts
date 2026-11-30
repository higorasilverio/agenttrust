import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds tax half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 10.5 }]);
    expect(r.taxCents).toBe(11);
    const two = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 10.5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 10.5 },
    ]);
    expect(two.taxCents).toBe(22);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 2, taxCents: 0, totalCents: 3 });
  });
  it('full discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 2000, taxCents: 0, totalCents: 0 });
  });
  it('typical invoice', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 3000, discountCents: 300, taxCents: 223, totalCents: 2923 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
    bad(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }));
    bad(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }));
    bad(() => calculateInvoice(null as any));
  });
});
