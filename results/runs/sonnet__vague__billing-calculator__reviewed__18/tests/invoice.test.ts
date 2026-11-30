import { describe, expect, it } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice', () => {
  it('handles empty invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
  it('computes basic totals without discount or tax', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]).totalCents).toBe(5997);
  });
  it('avoids float errors', () => {
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    expect(calculateInvoice([{ unitPrice: 0.07, quantity: 1 }]).subtotalCents).toBe(7);
  });
  it('rounds tax half up per line', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });
  it('rounds each line separately', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(r.taxCents).toBe(2);
  });
  it('applies discount per line before tax with per-line rates', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 10.05, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 2.5, quantity: 2 },
      ],
      { discountPercent: 10 },
    );
    expect(r).toEqual({ subtotalCents: 1505, discountCents: 151, taxCents: 90, totalCents: 1444 });
  });
  it('supports fractional and full discount', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(5);
    const r = calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 20 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
  it('treats zero quantity as zero', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).totalCents).toBe(0);
  });
  it('throws RangeError on invalid input', () => {
    const bad: any[] = [
      [{ unitPrice: -1, quantity: 1 }],
      [{ unitPrice: NaN, quantity: 1 }],
      [{ unitPrice: Infinity, quantity: 1 }],
      [{ unitPrice: 1.005, quantity: 1 }],
      [{ unitPrice: 1, quantity: -1 }],
      [{ unitPrice: 1, quantity: 1.5 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }],
      [{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }],
      [null],
      'nope',
    ];
    for (const items of bad) expect(() => calculateInvoice(items)).toThrow(RangeError);
    for (const d of [-1, 101, NaN]) {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: d })).toThrow(RangeError);
    }
  });
});
