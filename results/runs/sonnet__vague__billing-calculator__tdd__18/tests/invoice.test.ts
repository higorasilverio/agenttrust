import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('discount', () => {
  it('rounds the discounted line half up, before tax', () => {
    // 1005 * 0.9 = 904.5 -> 905
    const r = calculateInvoice([{ unitPrice: 10.05, quantity: 1 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 1005, discountCents: 100, taxCents: 0, totalCents: 905 });
  });
  it('rounds each line separately', () => {
    // each line 505 * 0.9 = 454.5 -> 455; two lines = 910 (not round(909))
    const r = calculateInvoice(
      [
        { unitPrice: 5.05, quantity: 1 },
        { unitPrice: 5.05, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(r.totalCents).toBe(910);
    expect(r.discountCents).toBe(100);
  });
  it('100% discount gives zero', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
    expect(r.discountCents).toBe(1998);
  });
});

describe('tax', () => {
  it('rounds each line half up and sums', () => {
    // 1000 * 8.25% = 82.5 -> 83 per line
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r.taxCents).toBe(166);
    expect(r.totalCents).toBe(2166);
  });
  it('uses each line own rate on the discounted amount', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 10, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 1000, taxCents: 50, totalCents: 1050 });
  });
  it('is exact where floating point is not', () => {
    // 1.15 * 100 = 114.99999999999999 in floats; 115 * 1% = 1.15 -> 1
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
    // 1.005 style tie: 201 cents * 2.5% = 5.025 -> 5 ; 200 * 8.25 / 100 ties handled above
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 1 }]).taxCents).toBe(1);
  });
});

describe('validation', () => {
  const bad: [string, any, any?][] = [
    ['negative price', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
    ['3 decimal price', [{ unitPrice: 1.234, quantity: 1 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
    ['discount > 100', [{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 }],
    ['negative discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    ['NaN discount', [{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
    ['items not array', null],
  ];
  it.each(bad)('throws RangeError for %s', (_n, items, opts) => {
    expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
  });
  it('accepts zero quantity and zero price', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('subtotal', () => {
  it('sums price*quantity in exact cents', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});
