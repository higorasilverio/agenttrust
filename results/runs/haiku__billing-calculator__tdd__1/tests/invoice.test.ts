import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('rule 2: line subtotal is unit price in cents times quantity', () => {
  it('computes subtotal exactly for 19.99 x 3', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });

  it('sums subtotals across lines', () => {
    const r = calculateInvoice([
      { unitPrice: 0.1, quantity: 3 },
      { unitPrice: 0.2, quantity: 1 },
    ]);
    expect(r.subtotalCents).toBe(50);
  });
});

describe('rule 6 (no discount/tax): total equals subtotal', () => {
  it('total is subtotal when discount and tax are zero', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.discountCents).toBe(0);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(5997);
  });
});

describe('rule 3: line discount, rounded half up to a cent', () => {
  it('applies a whole-percent discount', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(100);
  });

  it('rounds 22.5 cents up to 23', () => {
    // subtotal 45 cents, 50% = 22.5 -> 23
    const r = calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(23);
  });

  it('rounds 22.4 cents down to 22', () => {
    // subtotal 45 cents, 49.8% = 22.41 -> 22
    const r = calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 49.8 });
    expect(r.discountCents).toBe(22);
  });
});

describe('rule 4: line tax on (subtotal - discount), rounded half up', () => {
  it('taxes after discount', () => {
    // base 1000 - 10% discount (100) = 900; 10% tax = 90
    const r = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.taxCents).toBe(90);
  });

  it('rounds 82.5 cents up to 83 (8.25% of 1000)', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
  });

  it('rounds 22.4 cents down to 22', () => {
    const r = calculateInvoice([{ unitPrice: 22.4, quantity: 1, taxRatePercent: 1 }]);
    expect(r.taxCents).toBe(22);
  });
});

describe('rule 5: rounding happens per line, sums are not re-rounded', () => {
  it('sums per-line discounts instead of rounding the total discount', () => {
    // each line: 5 cents * 50% = 2.5 -> 3; two lines = 6 (not round(10 * 50%) = 5)
    const r = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(r.discountCents).toBe(6);
  });

  it('sums per-line taxes instead of rounding the total tax', () => {
    // each line: 30 cents * 1.5% = 0.45 -> 0; two lines = 0
    // (rounding the combined 60 cents * 1.5% = 0.9 -> 1 would be wrong)
    const r = calculateInvoice([
      { unitPrice: 0.3, quantity: 1, taxRatePercent: 1.5 },
      { unitPrice: 0.3, quantity: 1, taxRatePercent: 1.5 },
    ]);
    expect(r.taxCents).toBe(0);
  });
});

describe('rule 6: total = subtotal - discount + tax', () => {
  it('combines discount and tax', () => {
    // subtotal 1000; discount 10% = 100; base 900; tax 8.25% = 74.25 -> 74
    const r = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(r).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 74,
      totalCents: 974,
    });
  });
});

describe('rule 1: exact integer cents, no floating point drift', () => {
  it('handles 0.07 x 100 exactly', () => {
    const r = calculateInvoice([{ unitPrice: 0.07, quantity: 100 }]);
    expect(r.subtotalCents).toBe(700);
  });
});

describe('rule 9: RangeError for invalid input', () => {
  it('throws for negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for non-finite unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for quantity that is not a positive integer', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 0 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('throws for negative or non-finite taxRatePercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])).toThrow(RangeError);
  });

  it('throws for discountPercent outside 0..100 or non-finite', () => {
    const item = [{ unitPrice: 1, quantity: 1 }];
    expect(() => calculateInvoice(item, { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice(item, { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice(item, { discountPercent: Infinity })).toThrow(RangeError);
    expect(() => calculateInvoice(item, { discountPercent: NaN })).toThrow(RangeError);
  });

  it('accepts boundary discountPercent 0 and 100', () => {
    const item = [{ unitPrice: 1, quantity: 1 }];
    expect(calculateInvoice(item, { discountPercent: 0 }).discountCents).toBe(0);
    expect(calculateInvoice(item, { discountPercent: 100 }).discountCents).toBe(100);
  });
});

describe('rule 8: no items means every field is 0', () => {
  it('returns zeros for empty array', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('rule 10: input is not changed', () => {
  it('does not mutate items or options', () => {
    const items: LineItem[] = [{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });
});
