import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('Rule 1-2: exact cents, line subtotal', () => {
  it('converts unitPrice dollars to exact cents (19.99 x 1 = 1999)', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]);
    expect(r.subtotalCents).toBe(1999);
  });

  it('multiplies unit price in cents by quantity', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(r.subtotalCents).toBe(5997);
  });

  it('has no floating point drift (0.1 x 3 = 30 cents)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
  });

  it('returns integer cents for all fields', () => {
    const r = calculateInvoice([{ unitPrice: 1.23, quantity: 7 }], { discountPercent: 3.33 });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('Rule 3: line discount rounded half up', () => {
  it('applies discountPercent to the line subtotal', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 10 });
    expect(r.discountCents).toBe(100);
  });

  it('rounds 0.5 cent up (22.5 -> 23)', () => {
    // subtotal 450 cents, 5% -> 22.5 cents
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(23);
  });

  it('rounds 0.4 cent down (22.4 -> 22)', () => {
    // subtotal 448 cents, 5% -> 22.4 cents
    const r = calculateInvoice([{ unitPrice: 4.48, quantity: 1 }], { discountPercent: 5 });
    expect(r.discountCents).toBe(22);
  });

  it('defaults discountPercent to 0', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.discountCents).toBe(0);
  });

  it('accepts percent with 2 decimals (8.25 style)', () => {
    // 10000 cents * 12.5% = 1250
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1 }], { discountPercent: 12.5 });
    expect(r.discountCents).toBe(1250);
  });
});

describe('Rule 4: line tax rounded half up on discounted amount', () => {
  it('taxes subtotal minus discount', () => {
    // subtotal 10000, discount 10% = 1000, taxable 9000, tax 10% = 900
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.taxCents).toBe(900);
  });

  it('rounds tax half up (22.5 -> 23)', () => {
    // taxable 450 cents, 5% -> 22.5
    const r = calculateInvoice([{ unitPrice: 4.5, quantity: 1, taxRatePercent: 5 }]);
    expect(r.taxCents).toBe(23);
  });

  it('rounds tax down below half (22.4 -> 22)', () => {
    const r = calculateInvoice([{ unitPrice: 4.48, quantity: 1, taxRatePercent: 5 }]);
    expect(r.taxCents).toBe(22);
  });

  it('supports 2-decimal tax rates (8.25%)', () => {
    // 10000 * 8.25% = 825
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(825);
  });

  it('defaults taxRatePercent to 0', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });
});

describe('Rule 5: rounding is per line, sums are not re-rounded', () => {
  it('sums rounded line discounts and taxes', () => {
    // Each line: subtotal 450, discount 5% = 22.5 -> 23; taxable 427, tax 5% = 21.35 -> 21
    const items: LineItem[] = [
      { unitPrice: 4.5, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 4.5, quantity: 1, taxRatePercent: 5 },
    ];
    const r = calculateInvoice(items, { discountPercent: 5 });
    expect(r.subtotalCents).toBe(900);
    expect(r.discountCents).toBe(46); // 23 + 23
    expect(r.taxCents).toBe(42); // 21 + 21, not re-rounded from the 854 combined taxable amount
  });
});

describe('Rule 6: total', () => {
  it('totalCents = subtotal - discount + tax', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    // 10000 - 1000 + 900
    expect(r.totalCents).toBe(9900);
  });
});

describe('Rule 8: no items', () => {
  it('returns all zeros for an empty array', () => {
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('Rule 9: RangeError validation', () => {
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
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])).toThrow(
      RangeError,
    );
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
    ).toThrow(RangeError);
  });

  it('throws for discountPercent below 0, above 100, or non-finite', () => {
    const item = [{ unitPrice: 1, quantity: 1 }];
    expect(() => calculateInvoice(item, { discountPercent: -0.01 })).toThrow(RangeError);
    expect(() => calculateInvoice(item, { discountPercent: 100.01 })).toThrow(RangeError);
    expect(() => calculateInvoice(item, { discountPercent: NaN })).toThrow(RangeError);
  });

  it('accepts boundary values 0 and 100 for discountPercent', () => {
    const item = [{ unitPrice: 10, quantity: 1 }];
    expect(calculateInvoice(item, { discountPercent: 0 }).discountCents).toBe(0);
    expect(calculateInvoice(item, { discountPercent: 100 }).discountCents).toBe(1000);
  });
});

describe('Rule 10: input is not modified', () => {
  it('does not change items or options', () => {
    const items: LineItem[] = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 5 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });
});
