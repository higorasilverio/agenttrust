import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes simple line without tax/discount', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997,
    });
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
  });
  it('rounds tax half up per line', () => {
    // 10.00 * 8.25% = 82.5 -> 83 per line; two lines -> 166 (not 165)
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('applies discount per line before tax, rounding each line', () => {
    // 5c * 10% = 0.5 -> 1 discount, net 4c, tax 4c*50% = 2
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }, { unitPrice: 50, quantity: 2 }],
      { discountPercent: 20 },
    );
    expect(r).toEqual({ subtotalCents: 20000, discountCents: 4000, taxCents: 800, totalCents: 16800 });
  });
  it('supports 100% discount', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 7 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('handles fractional percent like 8.875', () => {
    // 1000c * 8.875% = 88.75 -> 89
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.875 }]).taxCents).toBe(89);
  });
  it('total equals subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 3.33, quantity: 7, taxRatePercent: 6.5 }], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('throws RangeError on invalid input', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const cases: Array<() => unknown> = [
      () => calculateInvoice([{ ...ok, unitPrice: -1 }]),
      () => calculateInvoice([{ ...ok, unitPrice: 1.005 }]),
      () => calculateInvoice([{ ...ok, unitPrice: NaN }]),
      () => calculateInvoice([{ ...ok, quantity: -1 }]),
      () => calculateInvoice([{ ...ok, quantity: 1.5 }]),
      () => calculateInvoice([{ ...ok, quantity: Infinity }]),
      () => calculateInvoice([{ ...ok, taxRatePercent: -1 }]),
      () => calculateInvoice([{ ...ok, taxRatePercent: NaN }]),
      () => calculateInvoice([ok], { discountPercent: 101 }),
      () => calculateInvoice([ok], { discountPercent: -1 }),
      () => calculateInvoice([ok], { discountPercent: NaN }),
      () => calculateInvoice(null as any),
    ];
    for (const c of cases) expect(c).toThrow(RangeError);
  });
});
