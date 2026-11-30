import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

const one = (unitPrice: number, quantity: number, taxRatePercent?: number) => ({ unitPrice, quantity, taxRatePercent });

describe('basics', () => {
  it('empty invoice is all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('whole cents from float-prone prices', () => {
    expect(calculateInvoice([one(19.99, 3)]).subtotalCents).toBe(5997);
    expect(calculateInvoice([one(0.1, 3), one(0.2, 1)]).subtotalCents).toBe(50);
  });
  it('defaults tax and discount to 0', () => {
    expect(calculateInvoice([one(10, 2)])).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000 });
  });
  it('tax rate 8.25% applied, half up', () => {
    const r = calculateInvoice([one(10, 1, 8.25)]);
    expect(r.taxCents).toBe(83); // 82.5 -> 83
    expect(r.totalCents).toBe(1083);
  });
  it('totals are consistent', () => {
    const r = calculateInvoice([one(9.99, 3, 7.5), one(1.15, 7, 20)], { discountPercent: 12.5 });
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('rounding', () => {
  it('rounds each line separately then sums (not sum then round)', () => {
    // each line: 5c * 1.10 = 5.5 -> 6 ; two lines = 12 (summed first would be 11)
    expect(calculateInvoice([one(0.05, 1, 10), one(0.05, 1, 10)]).totalCents).toBe(12);
  });
  it("tax rounds half up, not banker's", () => {
    expect(calculateInvoice([one(0.1, 1, 5)]).taxCents).toBe(1); // 0.5 -> 1
    expect(calculateInvoice([one(0.3, 1, 5)]).taxCents).toBe(2); // 1.5 -> 2
  });
  it('is exact where floats fail', () => {
    expect(calculateInvoice([one(1.15, 3, 0.5)]).taxCents).toBe(2); // 1.725 -> 2
    expect(calculateInvoice([one(2.85, 1, 5)]).taxCents).toBe(14); // 14.25 -> 14
  });
  it('rounds once per line: discount and tax on the exact value', () => {
    // 100c, 50.5% off, 10% tax: exact 54.45 -> 54 (double rounding gives 55)
    const r = calculateInvoice([one(1, 1, 10)], { discountPercent: 50.5 });
    expect(r.totalCents).toBe(54);
  });
  it('discount applied per line, rounded per line', () => {
    // 3 lines of 15c at 10% off: 13.5 -> 14 each; total 42 (summing first: 40.5 -> 41)
    const r = calculateInvoice([one(0.15, 1), one(0.15, 1), one(0.15, 1)], { discountPercent: 10 });
    expect(r.totalCents).toBe(42);
  });
  it('full discount yields zero', () => {
    const r = calculateInvoice([one(10, 1, 10)], { discountPercent: 100 });
    expect(r).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });
  it('quantity 0 allowed', () => {
    expect(calculateInvoice([one(10, 0)]).totalCents).toBe(0);
  });
});

describe('invalid input throws RangeError', () => {
  const bad = (f: () => unknown) => expect(f).toThrow(RangeError);
  it('negative price', () => bad(() => calculateInvoice([one(-1, 1)])));
  it('NaN / Infinity price', () => {
    bad(() => calculateInvoice([one(NaN, 1)]));
    bad(() => calculateInvoice([one(Infinity, 1)]));
  });
  it('more than 2 decimals in price', () => bad(() => calculateInvoice([one(1.005, 1)])));
  it('tiny sub-cent price 1e-9 is rejected', () => bad(() => calculateInvoice([one(1e-9, 1)])));
  it('tiny sub-cent price 1e-7 is rejected', () => bad(() => calculateInvoice([one(0.0000001, 1)])));
  it('negative / fractional / NaN quantity', () => {
    bad(() => calculateInvoice([one(1, -1)]));
    bad(() => calculateInvoice([one(1, 1.5)]));
    bad(() => calculateInvoice([one(1, NaN)]));
  });
  it('negative tax', () => bad(() => calculateInvoice([one(1, 1, -1)])));
  it('NaN tax', () => bad(() => calculateInvoice([one(1, 1, NaN)])));
  it('discount out of range', () => {
    bad(() => calculateInvoice([one(1, 1)], { discountPercent: -1 }));
    bad(() => calculateInvoice([one(1, 1)], { discountPercent: 100.01 }));
    bad(() => calculateInvoice([one(1, 1)], { discountPercent: NaN }));
  });
  it('tiny discount 1e-9 is rejected', () =>
    bad(() => calculateInvoice([one(1, 1)], { discountPercent: 1e-9 })));
  it('non-array items / null item', () => {
    bad(() => calculateInvoice(null as any));
    bad(() => calculateInvoice([null as any]));
  });
  it('string values rejected', () => {
    bad(() => calculateInvoice([{ unitPrice: '1' as any, quantity: 1 }]));
    bad(() => calculateInvoice([one(1, 1)], { discountPercent: '5' as any }));
  });
  it('huge amounts throw instead of losing precision', () => {
    bad(() => calculateInvoice([one(1e13, 1e9)]));
  });
});
