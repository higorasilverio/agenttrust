import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Each test checks one requirement from SPEC.md.

describe('basic totals (whole cents)', () => {
  it('returns subtotal, discount, tax, total as integer cents', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 2 }]);
    expect(inv).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 0, totalCents: 2000 });
  });

  it('converts dollars to cents exactly (0.1 + 0.2 style inputs)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
  });

  it('empty items gives a zero invoice', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('discount', () => {
  it('defaults to 0 when omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).discountCents).toBe(0);
  });

  it('applies discount per line before tax', () => {
    // 10.00 with 10% discount -> net 9.00; tax 10% on net -> 0.90; total 9.90
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv).toEqual({ subtotalCents: 1000, discountCents: 100, taxCents: 90, totalCents: 990 });
  });

  it('tax is computed on the discounted amount, not on the subtotal', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 50 },
    );
    // net 50.00, tax 5.00 (not 10.00)
    expect(inv.taxCents).toBe(500);
  });

  it('accepts discount of exactly 100', () => {
    const inv = calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100 });
    expect(inv.totalCents).toBe(0);
  });

  it('rejects discount above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('rejects negative discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects NaN discount', () => {
    expect(() => calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects null discount (null is not a number)', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 5, quantity: 1 }], { discountPercent: null as unknown as number }),
    ).toThrow(RangeError);
  });
});

describe('tax', () => {
  it('defaults to 0 when taxRatePercent is omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });

  it('supports fractional percentages such as 8.25%', () => {
    // 10.00 * 8.25% = 0.825 -> 83 cents (half-up is not triggered here, 82.5 -> 83)
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83);
  });

  it('each line uses its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 }, // 1000 cents -> tax 100
      { unitPrice: 10, quantity: 1, taxRatePercent: 20 }, // 1000 cents -> tax 200
    ]);
    expect(inv.taxCents).toBe(300);
  });

  it('rejects tax rate above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  it('rejects negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 5, quantity: 1, taxRatePercent: -0.5 }])).toThrow(RangeError);
  });
});

describe('rounding', () => {
  it('rounds half up on tax (x.5 cents goes up)', () => {
    // 0.05 * 10% = 0.005 dollars = 0.5 cents -> 1 cent
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(inv.taxCents).toBe(1);
  });

  it('rounds half up on discount (x.5 cents goes up)', () => {
    // 0.05 with 50% discount -> 2.5 cents discount -> 3 cents
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });

  it('rounds each line independently before summing', () => {
    // Each line's tax is 0.5 cents -> rounds to 1 each, so total tax is 2 (not 1)
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(inv.taxCents).toBe(2);
  });

  it('total equals subtotal minus discount plus tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });
});

describe('input validation (RangeError)', () => {
  it('rejects non-array items', () => {
    expect(() => calculateInvoice({} as never, {})).toThrow(RangeError);
  });

  it('rejects null options', () => {
    expect(() => calculateInvoice([], null as never)).toThrow(RangeError);
  });

  it('rejects null item', () => {
    expect(() => calculateInvoice([null as never])).toThrow(RangeError);
  });

  it('rejects unitPrice with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects string unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: '10' as never, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects string quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: '2' as never }])).toThrow(RangeError);
  });

  it('rejects a sparse array hole instead of silently skipping it', () => {
    const items = [, { unitPrice: 5, quantity: 1 }] as LineItemLike[];
    expect(() => calculateInvoice(items)).toThrow(RangeError);
  });

  it('throws RangeError when the total exceeds the safe integer range', () => {
    expect(() => calculateInvoice([{ unitPrice: 1e20, quantity: 1 }])).toThrow(RangeError);
  });
});

type LineItemLike = { unitPrice: number; quantity: number; taxRatePercent?: number };
