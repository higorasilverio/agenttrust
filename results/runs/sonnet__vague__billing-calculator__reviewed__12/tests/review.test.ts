import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('computes basic totals in whole cents', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }])).toEqual({
      subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000,
    });
  });
  it('is exact for float-unfriendly prices', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 100 }]).subtotalCents).toBe(11500);
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  });
  it('rounds tax half up per line', () => {
    // 0.10 * 5% = 0.005 -> 1 cent
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }]).taxCents).toBe(1);
    // 1.00 * 8.25% = 8.25 -> 8
    expect(calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(8);
  });
  it('sums per-line rounded taxes (not rounding the sum)', () => {
    const items = [
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(2);
  });
  it('uses each line own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
    expect(r.totalCents).toBe(2100);
  });
  it('applies discount before tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 5000, taxCents: 500, totalCents: 5500 });
  });
  it('applies discount half up per line', () => {
    // 0.05 * 10% = 0.5 cent -> 1
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(1);
    expect(r.totalCents).toBe(4);
  });
  it('rounds a line once, not discount and tax separately (no double rounding)', () => {
    // exact net = 4.5c, tax 100% = 4.5 -> 5
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 100 }], { discountPercent: 10 });
    expect(r.taxCents).toBe(5);
  });
  it('total = subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [{ unitPrice: 12.34, quantity: 3, taxRatePercent: 8.25 }, { unitPrice: 0.99, quantity: 7, taxRatePercent: 5 }],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('empty items gives zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('100% discount works', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 10 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1998, discountCents: 1998, taxCents: 0, totalCents: 0 });
  });
  it('quantity 0 and price 0 are valid', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 0, quantity: 3 }]).totalCents).toBe(0);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    calculateInvoice(items, { discountPercent: 5 });
    expect(items).toEqual([{ unitPrice: 1, quantity: 1 }]);
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, any, any?][] = [
      ['negative price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['3 decimal price', [{ unitPrice: 1.005, quantity: 1 }]],
      ['string price', [{ unitPrice: '1', quantity: 1 }]],
      ['undefined price', [{ quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['missing quantity', [{ unitPrice: 1 }]],
      ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
      ['Infinity tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
      ['negative discount', [], { discountPercent: -1 }],
      ['discount > 100', [], { discountPercent: 100.01 }],
      ['NaN discount', [], { discountPercent: NaN }],
      ['Infinity discount', [], { discountPercent: Infinity }],
      ['null item', [null]],
      ['items not array', 'abc'],
      ['items undefined', undefined],
      ['null options', [], null],
      ['unsafe-large total', [{ unitPrice: 1e15, quantity: 1e15 }]],
    ];
    for (const [name, items, opts] of bad) {
      it(name, () => {
        expect(() => calculateInvoice(items, opts)).toThrow(RangeError);
      });
    }
  });
});
