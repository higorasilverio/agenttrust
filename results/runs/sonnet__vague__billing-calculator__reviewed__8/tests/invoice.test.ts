import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('avoids float errors in price', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });
  it('rounds tax half up', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line separately then sums', () => {
    const line = { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }; // 0.5 -> 1 each
    expect(calculateInvoice([line, line]).taxCents).toBe(2);
  });
  it('applies discount per line before tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }, { unitPrice: 0.05, quantity: 1 }],
      { discountPercent: 50 },
    );
    // line 1: 2.5 * 1.5 = 3.75 -> 4 (net 3, tax 1); line 2: 2.5 -> 3
    expect(r).toEqual({ subtotalCents: 10, discountCents: 4, taxCents: 1, totalCents: 7 });
  });
  it('100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([], { discountPercent: 101 }),
      () => calculateInvoice([], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
