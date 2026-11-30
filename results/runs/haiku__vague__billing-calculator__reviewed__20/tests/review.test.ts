import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('basic totals', () => {
  it('sums a single line exactly in cents', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('avoids binary floating point drift (0.1 x 3 = 0.30 exactly)', () => {
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('accepts quantity 0 as a zero-amount line', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 0 }]).subtotalCents).toBe(0);
  });

  it('defaults tax rate to 0 when omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });

  it('defaults discount to 0 when options are omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).discountCents).toBe(0);
  });
});

describe('rounding', () => {
  it('rounds a tax of exactly half a cent up', () => {
    // 1 cent at 50% tax = 0.5 cent -> 1 cent (half up)
    expect(calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]).taxCents).toBe(1);
  });

  it('rounds a discount of exactly half a cent up', () => {
    // 15 cents at 50% discount = 7.5 cents -> 8 cents (half up), net 7
    const inv = calculateInvoice([{ unitPrice: 0.15, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(8);
    expect(inv.totalCents).toBe(7);
  });

  it('rounds tax per line, then sums the lines', () => {
    // Each line: 5 cents, 10% tax = 0.5 cent -> 1 cent per line; sum = 2, not 1
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(2);
    expect(inv.totalCents).toBe(12);
  });

  it('supports tax rates with two decimal places', () => {
    // 1000 cents * 8.25% = 82.5 cents -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });
});

describe('discount and tax ordering', () => {
  it('applies the discount before tax', () => {
    // 1000 cents, 10% discount -> 900 net; 10% tax on 900 = 90 (not on 1000 = 100)
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(100);
    expect(inv.taxCents).toBe(90);
    expect(inv.totalCents).toBe(990);
  });

  it('a 100% discount yields zero tax and zero total', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 2, taxRatePercent: 20 }],
      { discountPercent: 100 },
    );
    expect(inv).toEqual({ subtotalCents: 2000, discountCents: 2000, taxCents: 0, totalCents: 0 });
  });

  it('applies each line its own tax rate', () => {
    // Line A: 1000 cents at 8.25% = 83; Line B: 500 cents at 0% = 0
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 5, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(inv).toEqual({ subtotalCents: 1500, discountCents: 0, taxCents: 83, totalCents: 1583 });
  });
});

describe('invalid input throws RangeError', () => {
  it('rejects non-array items', () => {
    expect(() => calculateInvoice({ unitPrice: 1, quantity: 1 } as never)).toThrow(RangeError);
  });

  it('rejects a null line item', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  it('rejects a negative unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a unit price with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a NaN unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects an Infinity unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a non-number unit price', () => {
    expect(() => calculateInvoice([{ unitPrice: '9.99' as never, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects a fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects a NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('rejects a negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  it('rejects a discount below 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects a discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('rejects a NaN discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects null options', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], null as never)).toThrow(RangeError);
  });

  it('throws RangeError instead of returning an unsafe number on overflow', () => {
    expect(() => calculateInvoice([{ unitPrice: 1e15, quantity: 1e15 }])).toThrow(RangeError);
  });
});
