import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('is exact for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
  });

  it('rounds tax half up per line', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
      { unitPrice: 1, quantity: 1, taxRatePercent: 0.5 },
    ]);
    expect(r.taxCents).toBe(2);
    expect(r.totalCents).toBe(202);
  });

  it('applies discount per line before tax', () => {
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 91, totalCents: 996 });
  });

  it('supports different tax rates and fractional percents', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
        { unitPrice: 5, quantity: 1 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.subtotalCents).toBe(4498);
    expect(r.taxCents).toBe(289);
    expect(r.discountCents).toBe(4498 - 3498 - 438);
    expect(r.totalCents).toBe(3498 + 438 + 289);
  });

  it('100% discount zeroes everything', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 2997, discountCents: 2997, taxCents: 0, totalCents: 0 });
  });

  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
      () => calculateInvoice([], { discountPercent: 101 }),
      () => calculateInvoice([], { discountPercent: -0.1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
