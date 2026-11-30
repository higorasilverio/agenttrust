import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('tax', () => {
  it('rounds half up per line, then sums', () => {
    // 10.00 @ 8.25% = 82.5 -> 83 ; twice = 166 (not 165 from rounding the sum)
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ]);
    expect(r).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 166, totalCents: 2166 });
  });
  it('uses each line own rate', () => {
    const r = calculateInvoice([
      { unitPrice: 1, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 1, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(50);
  });
  it('is exact where floating point would round down', () => {
    // 1.005 style: 1.15 * 100 * 0.5% -> 0.575 exact half => 1
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
  });
});

describe('discount', () => {
  it('is applied per line (rounded half up) before tax', () => {
    // 0.05 * 10% = 0.5c -> 1c discount each; net 4c each; tax 50% = 2c each
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
        { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      ],
      { discountPercent: 10 },
    );
    expect(r).toEqual({ subtotalCents: 10, discountCents: 2, taxCents: 4, totalCents: 12 });
  });
  it('100% discount zeroes everything', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('taxes the discounted amount', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 20 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 2000, taxCents: 800, totalCents: 8800 });
  });
});

describe('validation (RangeError)', () => {
  const ok = { unitPrice: 1, quantity: 1 };
  const bad: [string, any, any?][] = [
    ['negative price', [{ ...ok, unitPrice: -1 }]],
    ['NaN price', [{ ...ok, unitPrice: NaN }]],
    ['Infinity price', [{ ...ok, unitPrice: Infinity }]],
    ['3 decimal price', [{ ...ok, unitPrice: 1.005 }]],
    ['fractional quantity', [{ ...ok, quantity: 1.5 }]],
    ['negative quantity', [{ ...ok, quantity: -1 }]],
    ['NaN quantity', [{ ...ok, quantity: NaN }]],
    ['negative tax', [{ ...ok, taxRatePercent: -1 }]],
    ['NaN tax', [{ ...ok, taxRatePercent: NaN }]],
    ['3 decimal tax', [{ ...ok, taxRatePercent: 8.255 }]],
    ['negative discount', [ok], { discountPercent: -1 }],
    ['discount over 100', [ok], { discountPercent: 100.01 }],
    ['NaN discount', [ok], { discountPercent: NaN }],
    ['non-array items', null],
  ];
  for (const [name, items, opts] of bad) {
    it('rejects ' + name, () => {
      expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
    });
  }
  it('accepts zero quantity and zero price', () => {
    expect(calculateInvoice([{ unitPrice: 0, quantity: 0 }]).totalCents).toBe(0);
  });
});

describe('subtotal', () => {
  it('sums lines in exact cents (no float error)', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 19.99, quantity: 2 },
    ]);
    expect(r).toEqual({ subtotalCents: 4028, discountCents: 0, taxCents: 0, totalCents: 4028 });
  });
  it('empty invoice is zero', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});
