import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('calculateInvoice', () => {
  it('returns zeros for empty items', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('converts dollars to exact cents', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
    expect(calc([{ unitPrice: 1.01, quantity: 1 }]).subtotalCents).toBe(101);
  });
  it('rounds tax half up per line, then sums lines', () => {
    // 5c * 10% = 0.5c -> 1c per line; two lines -> 2 (not round(1.0)=1 on the sum either way, but not 0)
    const h = calc([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(h.taxCents).toBe(2);
  });
  it('rounds per line, not on the sum (sum of rounded differs from rounded sum)', () => {
    // each line: 10c * 4% = 0.4c -> 0. Three lines -> 0 (rounded sum would be 1)
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.1, quantity: 1, taxRatePercent: 4 }));
    expect(calc(items).taxCents).toBe(0);
  });
  it('rounds half up exactly at .5 even when float would be below', () => {
    // 1.15 * 10% = 11.5c -> 12
    expect(calc([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
    // 1.005-style: 1.01 * 50% tax = 50.5c -> 51
    expect(calc([{ unitPrice: 1.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(51);
  });
  it('uses each line own tax rate', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(150);
    expect(r.totalCents).toBe(3150);
  });
  it('applies discount per line before tax', () => {
    const r = calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 50 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 500, taxCents: 50, totalCents: 550 });
  });
  it('total = subtotal - discount + tax', () => {
    const r = calc(
      [
        { unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.33, quantity: 3, taxRatePercent: 20 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
  it('discount rounds half up per line', () => {
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.05, quantity: 1 }));
    expect(calc(items, { discountPercent: 10 }).discountCents).toBe(3);
  });
  it('100% discount gives zero tax and total', () => {
    const r = calc([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(0);
  });
  it('handles quantity 0', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 1 }];
    calc(items);
    expect(items).toEqual([{ unitPrice: 1, quantity: 1 }]);
  });
  it('is exact for large but valid amounts', () => {
    expect(calc([{ unitPrice: 1234567.89, quantity: 1000 }]).subtotalCents).toBe(123456789000);
  });

  describe('invalid input throws RangeError', () => {
    const bad: [string, any, any?][] = [
      ['negative price', [{ unitPrice: -1, quantity: 1 }]],
      ['NaN price', [{ unitPrice: NaN, quantity: 1 }]],
      ['Infinity price', [{ unitPrice: Infinity, quantity: 1 }]],
      ['string price', [{ unitPrice: '1', quantity: 1 }]],
      ['3 decimal price', [{ unitPrice: 1.001, quantity: 1 }]],
      ['3 decimal large price', [{ unitPrice: 10000000.001, quantity: 1 }]],
      ['3 decimal huge price', [{ unitPrice: 1e9 + 0.001, quantity: 1 }]],
      ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
      ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
      ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
      ['missing quantity', [{ unitPrice: 1 }]],
      ['negative tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
      ['NaN tax', [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }]],
      ['discount > 100', [], { discountPercent: 100.01 }],
      ['discount 101', [], { discountPercent: 101 }],
      ['negative discount', [], { discountPercent: -1 }],
      ['NaN discount', [], { discountPercent: NaN }],
      ['items not array', null],
      ['null item', [null]],
      ['overflowing amount', [{ unitPrice: 9e12, quantity: 9e12 }]],
    ];
    for (const [name, items, opts] of bad) {
      it(name, () => {
        expect(() => calc(items, opts)).toThrow(RangeError);
      });
    }
  });
});
