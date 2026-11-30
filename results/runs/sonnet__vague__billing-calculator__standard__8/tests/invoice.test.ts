import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('computes basic line with tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }])).toEqual({
      subtotalCents: 3000,
      discountCents: 0,
      taxCents: 248,
      totalCents: 3248,
    });
  });

  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 3 }]).subtotalCents).toBe(21);
  });

  it('rounds tax half up per line and sums lines', () => {
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(r.taxCents).toBe(2);
  });

  it('applies discount before tax', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 15 })).toEqual({
      subtotalCents: 1000,
      discountCents: 150,
      taxCents: 85,
      totalCents: 935,
    });
  });

  it('rounds discount per line half up', () => {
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

  it('supports 100% discount', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 })).toEqual({
      subtotalCents: 1000,
      discountCents: 1000,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('throws RangeError on invalid input', () => {
    const bad = [
      () => calculateInvoice([{ unitPrice: -1, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }),
      () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }),
    ];
    for (const f of bad) expect(f).toThrow(RangeError);
  });
});
