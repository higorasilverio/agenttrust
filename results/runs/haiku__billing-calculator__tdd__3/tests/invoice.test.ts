import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('rule 1: results are exact integer cents (no floating-point drift)', () => {
  it('gives exact cents for 0.1 × 3 (float would give 0.30000000000000004)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
    expect(Number.isInteger(invoice.totalCents)).toBe(true);
  });
});

describe('rule 8: no items means every field is 0', () => {
  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('rule 9: RangeError on invalid input', () => {
  it('throws for negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for non-finite unitPrice (Infinity)', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for NaN unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  it('throws for quantity 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 0 }])).toThrow(RangeError);
  });

  it('throws for negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -2 }])).toThrow(RangeError);
  });

  it('throws for non-integer quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('throws for negative taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]),
    ).toThrow(RangeError);
  });

  it('throws for non-finite taxRatePercent', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]),
    ).toThrow(RangeError);
  });

  it('throws for discountPercent below 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -0.01 })).toThrow(RangeError);
  });

  it('throws for discountPercent above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('throws for non-finite discountPercent (NaN)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('accepts the boundaries: unitPrice 0, taxRatePercent 0, discountPercent 0 and 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 1, taxRatePercent: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});

describe('rule 10: input is not modified', () => {
  it('does not change the items or options passed in', () => {
    const items = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsCopy = structuredClone(items);
    const optionsCopy = structuredClone(options);
    calculateInvoice(items, options);
    expect(items).toEqual(itemsCopy);
    expect(options).toEqual(optionsCopy);
  });
});

describe('rule 2: line subtotal = unit price in cents × quantity', () => {
  it('multiplies unit price in cents by quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
  });
});

describe('rule 3: line discount = subtotal × discountPercent / 100, rounded half up', () => {
  it('rounds exactly .5 cent up', () => {
    // 2250 cents × 1% = 22.5 → 23
    const invoice = calculateInvoice([{ unitPrice: 0.25, quantity: 90 }], { discountPercent: 1 });
    expect(invoice.discountCents).toBe(23);
  });

  it('rounds below .5 cent down', () => {
    // 2240 cents × 1% = 22.4 → 22
    const invoice = calculateInvoice([{ unitPrice: 0.28, quantity: 80 }], { discountPercent: 1 });
    expect(invoice.discountCents).toBe(22);
  });

  it('defaults discountPercent to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });
});

describe('rule 4: line tax = (subtotal − discount) × taxRatePercent / 100, rounded half up', () => {
  it('applies tax to the discounted line amount', () => {
    // subtotal 1000, discount 10% = 100, taxable 900, tax 8.25% = 74.25 → 74
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.taxCents).toBe(74);
  });

  it('rounds exactly .5 cent up', () => {
    // 1000 × 8.25% = 82.5 → 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  it('defaults taxRatePercent to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('rule 5: rounding is per line; totals are sums of line values', () => {
  it('rounds each line before summing (no re-rounding of the sum)', () => {
    // Each line: 50 cents × 1% = 0.5 → 1 cent. Sum of lines = 2, not round(1.0) = 1.
    const invoice = calculateInvoice(
      [
        { unitPrice: 0.5, quantity: 1 },
        { unitPrice: 0.5, quantity: 1 },
      ],
      { discountPercent: 1 },
    );
    expect(invoice.discountCents).toBe(2);
  });
});

describe('rule 6: totalCents = subtotal − discount + tax', () => {
  it('combines subtotal, discount and tax', () => {
    // 1000 − 100 + 74 = 974
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.totalCents).toBe(974);
  });
});
