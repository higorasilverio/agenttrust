import { describe, it, expect } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

describe('calculateInvoice', () => {
  it('basic subtotal/total in cents', () => {
    expect(calc([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997, discountCents: 0, taxCents: 0, totalCents: 5997,
    });
  });
  it('empty items gives zeros', () => {
    expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('float-prone prices are exact', () => {
    expect(calc([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
    expect(calc([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
    expect(calc([{ unitPrice: 4.35, quantity: 100 }]).subtotalCents).toBe(43500);
  });
  it('tax rounds half up per line', () => {
    expect(calc([{ unitPrice: 1, quantity: 1, taxRatePercent: 0.5 }]).taxCents).toBe(1);
    expect(calc([{ unitPrice: 0.1, quantity: 1, taxRatePercent: 4.9 }]).taxCents).toBe(0);
    expect(calc([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
  it('tax is rounded per line, then summed', () => {
    const l = { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 }; // 0.5 -> 1 each
    expect(calc([l, l, l]).taxCents).toBe(3);
  });
  it('each line has its own tax rate', () => {
    const r = calc([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1 },
    ]);
    expect(r.taxCents).toBe(100);
  });
  it('discount applied per line before tax', () => {
    const r = calc([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(r).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
  it('discounted line rounds half up, discount = line - net', () => {
    const r = calc([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(0);
    expect(r.totalCents).toBe(5);
    expect(calc([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 10 }).totalCents).toBe(14);
  });
  it('tax computed on discounted (rounded) net', () => {
    expect(
      calc([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 }).taxCents,
    ).toBe(7);
  });
  it('100% discount zeroes everything', () => {
    const r = calc([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('totals are consistent', () => {
    const r = calc(
      [
        { unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.33, quantity: 3, taxRatePercent: 7 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
    expect(Number.isInteger(r.totalCents)).toBe(true);
  });
  it('options optional', () => {
    expect(() => calc([{ unitPrice: 1, quantity: 1 }], {})).not.toThrow();
    expect(() => calc([{ unitPrice: 1, quantity: 1 }])).not.toThrow();
  });
  it('quantity 0 is fine', () => {
    expect(calc([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });

  describe('invalid input throws RangeError', () => {
    const ok = { unitPrice: 1, quantity: 1 };
    const bad: [string, () => unknown][] = [
      ['items not array', () => calc(undefined as any)],
      ['null item', () => calc([null as any])],
      ['negative price', () => calc([{ ...ok, unitPrice: -1 }])],
      ['NaN price', () => calc([{ ...ok, unitPrice: NaN }])],
      ['Infinity price', () => calc([{ ...ok, unitPrice: Infinity }])],
      ['string price', () => calc([{ ...ok, unitPrice: '1' as any }])],
      ['missing price', () => calc([{ quantity: 1 } as any])],
      ['3 decimals price', () => calc([{ ...ok, unitPrice: 1.005 }])],
      ['negative quantity', () => calc([{ ...ok, quantity: -1 }])],
      ['NaN quantity', () => calc([{ ...ok, quantity: NaN }])],
      ['missing quantity', () => calc([{ unitPrice: 1 } as any])],
      ['negative tax', () => calc([{ ...ok, taxRatePercent: -1 }])],
      ['NaN tax', () => calc([{ ...ok, taxRatePercent: NaN }])],
      ['negative discount', () => calc([ok], { discountPercent: -1 })],
      ['discount > 100', () => calc([ok], { discountPercent: 100.01 })],
      ['NaN discount', () => calc([ok], { discountPercent: NaN })],
      ['huge amount', () => calc([{ unitPrice: 1e15, quantity: 1e15 }])],
    ];
    for (const [name, fn] of bad) it(name, () => expect(fn).toThrow(RangeError));
  });

  it('does not mutate input', () => {
    const items = [{ unitPrice: 1, quantity: 2 }];
    const copy = JSON.parse(JSON.stringify(items));
    calc(items, { discountPercent: 5 });
    expect(items).toEqual(copy);
  });
  it('large but safe values work exactly', () => {
    expect(calc([{ unitPrice: 1000000, quantity: 1000 }]).subtotalCents).toBe(100000000000);
  });
});
