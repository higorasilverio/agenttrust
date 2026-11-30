import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

// Rule 1 + 2: unit price in dollars is converted exactly to cents; line subtotal = cents × quantity.
describe('rule 1-2: exact cents and line subtotal', () => {
  it('multiplies unit price in cents by quantity', () => {
    expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
      subtotalCents: 5997,
      discountCents: 0,
      taxCents: 0,
      totalCents: 5997,
    });
  });

  it('avoids floating point error for prices that are not exact in binary', () => {
    // 1.15 * 100 === 114.99999999999999 in IEEE 754
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
    // 0.1 * 3 === 0.30000000000000004 in IEEE 754
    expect(calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]).subtotalCents).toBe(30);
  });
});

// Rule 3: discount = subtotal × discountPercent / 100, rounded half up. Default 0.
describe('rule 3: line discount', () => {
  it('applies a percentage discount to the line subtotal', () => {
    const result = calculateInvoice([{ unitPrice: 19.99, quantity: 1 }], { discountPercent: 10 });
    expect(result.discountCents).toBe(200); // 199.9 -> 200
    expect(result.totalCents).toBe(1999 - 200);
  });

  it('rounds 0.5 cent up', () => {
    // 45 cents × 50% = 22.5 -> 23
    expect(calculateInvoice([{ unitPrice: 0.45, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(23);
  });

  it('rounds below 0.5 cent down', () => {
    // 41 cents × 10% = 4.1 -> 4
    expect(calculateInvoice([{ unitPrice: 0.41, quantity: 1 }], { discountPercent: 10 }).discountCents).toBe(4);
    // 44 cents × 50% = 22.0 -> 22 (exact)
    expect(calculateInvoice([{ unitPrice: 0.44, quantity: 1 }], { discountPercent: 50 }).discountCents).toBe(22);
  });

  it('defaults discount to 0 when no options are given', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).discountCents).toBe(0);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], {}).discountCents).toBe(0);
  });
});

// Rule 4: tax = (subtotal − discount) × taxRatePercent / 100, rounded half up. Default 0.
describe('rule 4: line tax', () => {
  it('rounds 0.5 cent tax up', () => {
    // 1000 cents × 8.25% = 82.5 -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
  });

  it('computes tax on the subtotal after discount', () => {
    // 1000 − 10% (100) = 900; 900 × 10% = 90
    const result = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(result.discountCents).toBe(100);
    expect(result.taxCents).toBe(90);
  });

  it('defaults tax to 0 when taxRatePercent is omitted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }]).taxCents).toBe(0);
  });
});

// Rule 5: rounding happens per line; sums are never rounded again.
describe('rule 5: per-line rounding', () => {
  it('rounds discount per line, not on the sum', () => {
    // Each line: 45 × 50% = 22.5 -> 23. Sum of lines = 46. Rounding the raw sum (45) would give 45.
    const items: LineItem[] = [
      { unitPrice: 0.45, quantity: 1 },
      { unitPrice: 0.45, quantity: 1 },
    ];
    expect(calculateInvoice(items, { discountPercent: 50 }).discountCents).toBe(46);
  });

  it('rounds tax per line, not on the sum', () => {
    // Each line: 45 × 10% = 4.5 -> 5. Sum = 10. Rounding the raw sum (90 × 10% = 9) would give 9.
    const items: LineItem[] = [
      { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.45, quantity: 1, taxRatePercent: 10 },
    ];
    expect(calculateInvoice(items).taxCents).toBe(10);
  });

  it('sums line subtotals, discounts and taxes', () => {
    const items: LineItem[] = [
      { unitPrice: 1.5, quantity: 2, taxRatePercent: 10 }, // subtotal 300, tax 30
      { unitPrice: 2.25, quantity: 4, taxRatePercent: 5 }, // subtotal 900, tax 45
    ];
    const result = calculateInvoice(items);
    expect(result.subtotalCents).toBe(1200);
    expect(result.taxCents).toBe(75);
  });
});

// Rule 6: total = subtotal − discount + tax.
describe('rule 6: total', () => {
  it('equals subtotal − discount + tax', () => {
    // 2000 subtotal; 10% discount = 200; base 1800; 8.25% tax = 148.5 -> 149
    const result = calculateInvoice([{ unitPrice: 10, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 10 });
    expect(result).toEqual({
      subtotalCents: 2000,
      discountCents: 200,
      taxCents: 149,
      totalCents: 1949,
    });
  });
});

// Rule 7: percent values with 2 decimal places work exactly.
describe('rule 7: percent with 2 decimal places', () => {
  it('handles a discount of 8.25% exactly', () => {
    // 1000 × 8.25% = 82.5 -> 83
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 }).discountCents).toBe(83);
  });
});

// Rule 8: no items means all fields are 0.
describe('rule 8: no items', () => {
  it('returns all zeros for an empty list', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  it('returns all zeros for an empty list even with options', () => {
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

// Rule 9: RangeError for invalid inputs.
describe('rule 9: RangeError on invalid input', () => {
  it.each([
    ['negative unitPrice', [{ unitPrice: -1, quantity: 1 }]],
    ['NaN unitPrice', [{ unitPrice: NaN, quantity: 1 }]],
    ['Infinity unitPrice', [{ unitPrice: Infinity, quantity: 1 }]],
    ['zero quantity', [{ unitPrice: 1, quantity: 0 }]],
    ['negative quantity', [{ unitPrice: 1, quantity: -1 }]],
    ['fractional quantity', [{ unitPrice: 1, quantity: 1.5 }]],
    ['NaN quantity', [{ unitPrice: 1, quantity: NaN }]],
    ['negative taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    ['Infinity taxRatePercent', [{ unitPrice: 1, quantity: 1, taxRatePercent: Infinity }]],
  ])('throws for %s', (_label, items) => {
    expect(() => calculateInvoice(items as LineItem[])).toThrow(RangeError);
  });

  it.each([
    ['negative discountPercent', -1],
    ['discountPercent above 100', 100.01],
    ['NaN discountPercent', NaN],
    ['Infinity discountPercent', Infinity],
    ['-Infinity discountPercent', -Infinity],
  ])('throws for %s', (_label, discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  it('accepts boundary values', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 1, taxRatePercent: 0 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});

// Rule 10: input is not changed.
describe('rule 10: input is not mutated', () => {
  it('leaves items and options unchanged', () => {
    const items: LineItem[] = [{ unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsBefore = JSON.stringify(items);
    const optionsBefore = JSON.stringify(options);
    calculateInvoice(items, options);
    expect(JSON.stringify(items)).toBe(itemsBefore);
    expect(JSON.stringify(options)).toBe(optionsBefore);
  });
});
