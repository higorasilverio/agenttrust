import { describe, it, expect } from 'vitest';
import { calculateInvoice, type LineItem } from '../src/index';

describe('Rule 1: exact integer cents', () => {
  it('converts a 2-decimal dollar price to whole cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 1 }]);
    expect(invoice.subtotalCents).toBe(1999);
  });

  it('avoids floating point errors for prices like 1.15', () => {
    // 1.15 * 100 === 114.99999999999999 in IEEE 754
    const invoice = calculateInvoice([{ unitPrice: 1.15, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(345);
  });

  it('returns integers for every output field', () => {
    const invoice = calculateInvoice(
      [{ unitPrice: 4.48, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 5 },
    );
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('Rule 2: line subtotal', () => {
  it('is unit price in cents times quantity', () => {
    const invoice = calculateInvoice([{ unitPrice: 2.5, quantity: 4 }]);
    expect(invoice.subtotalCents).toBe(1000);
  });

  it('sums subtotals across lines', () => {
    const invoice = calculateInvoice([
      { unitPrice: 2.5, quantity: 4 },
      { unitPrice: 0.99, quantity: 2 },
    ]);
    expect(invoice.subtotalCents).toBe(1198);
  });
});

describe('Rule 3: line discount, rounded half up, default 0', () => {
  it('rounds 22.5 cents up to 23', () => {
    // 450 cents * 5% = 22.5
    const invoice = calculateInvoice([{ unitPrice: 4.5, quantity: 1 }], {
      discountPercent: 5,
    });
    expect(invoice.discountCents).toBe(23);
  });

  it('rounds 22.4 cents down to 22', () => {
    // 448 cents * 5% = 22.4
    const invoice = calculateInvoice([{ unitPrice: 4.48, quantity: 1 }], {
      discountPercent: 5,
    });
    expect(invoice.discountCents).toBe(22);
  });

  it('defaults discountPercent to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.discountCents).toBe(0);
  });
});

describe('Rule 4: line tax on discounted amount, rounded half up, default 0', () => {
  it('computes tax on (subtotal - discount) and rounds half up', () => {
    // 1000 cents, 10% discount -> 100 off, taxable 900, 900 * 8.25% = 74.25 -> 74
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice.taxCents).toBe(74);
  });

  it('rounds a 0.5 cent tax up', () => {
    // 1000 cents * 8.25% = 82.5 -> 83
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  it('defaults taxRatePercent to 0', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(invoice.taxCents).toBe(0);
  });
});

describe('Rule 5: rounding is per line, sums are not rounded again', () => {
  it('rounds each line discount separately', () => {
    // Each line: 45 cents * 50% = 22.5 -> 23. Two lines -> 46.
    // Rounding the unrounded sum (45) would give 45, which is wrong.
    const items: LineItem[] = [
      { unitPrice: 0.45, quantity: 1 },
      { unitPrice: 0.45, quantity: 1 },
    ];
    const invoice = calculateInvoice(items, { discountPercent: 50 });
    expect(invoice.discountCents).toBe(46);
  });

  it('rounds each line tax separately', () => {
    // Each line: 1000 * 8.25% = 82.5 -> 83. Two lines -> 166.
    const items: LineItem[] = [
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    ];
    const invoice = calculateInvoice(items);
    expect(invoice.taxCents).toBe(166);
  });
});

describe('Rule 6: total', () => {
  it('is subtotal minus discount plus tax', () => {
    // subtotal 1000; discount 10% = 100; taxable 900; tax 8.25% = 74.25 -> 74
    const invoice = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 10 },
    );
    expect(invoice).toEqual({
      subtotalCents: 1000,
      discountCents: 100,
      taxCents: 74,
      totalCents: 974,
    });
  });
});

describe('Rule 7: percent values with 2 decimal places', () => {
  it('applies 8.25 exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    // 10000 * 8.25% = 825
    expect(invoice.taxCents).toBe(825);
  });

  it('applies a discount with 2 decimals exactly', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1 }], {
      discountPercent: 12.5,
    });
    // 10000 * 12.5% = 1250
    expect(invoice.discountCents).toBe(1250);
  });
});

describe('Rule 8: no items', () => {
  it('returns every field as 0', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('returns zeros even with options set', () => {
    expect(calculateInvoice([], { discountPercent: 10 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('Rule 9: RangeError on invalid input', () => {
  const badUnitPrices = [-1, NaN, Infinity, -Infinity];
  for (const unitPrice of badUnitPrices) {
    it(`throws for unitPrice ${unitPrice}`, () => {
      expect(() => calculateInvoice([{ unitPrice, quantity: 1 }])).toThrow(RangeError);
    });
  }

  const badQuantities = [0, -1, 1.5, NaN, Infinity];
  for (const quantity of badQuantities) {
    it(`throws for quantity ${quantity}`, () => {
      expect(() => calculateInvoice([{ unitPrice: 1, quantity }])).toThrow(RangeError);
    });
  }

  const badTaxRates = [-1, NaN, Infinity, -Infinity];
  for (const taxRatePercent of badTaxRates) {
    it(`throws for taxRatePercent ${taxRatePercent}`, () => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent }]),
      ).toThrow(RangeError);
    });
  }

  const badDiscounts = [-1, 100.01, 101, NaN, Infinity, -Infinity];
  for (const discountPercent of badDiscounts) {
    it(`throws for discountPercent ${discountPercent}`, () => {
      expect(() =>
        calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent }),
      ).toThrow(RangeError);
    });
  }

  it('accepts boundary values: unitPrice 0, taxRatePercent 0, discountPercent 0 and 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 1 }])).not.toThrow();
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 0 }]),
    ).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });

  it('discountPercent 100 discounts the whole subtotal', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 2 }], { discountPercent: 100 });
    expect(invoice.discountCents).toBe(3998);
    expect(invoice.totalCents).toBe(0);
  });
});

describe('Rule 10: input is not changed', () => {
  it('leaves items and options untouched', () => {
    const items: LineItem[] = [
      { unitPrice: 19.99, quantity: 2, taxRatePercent: 8.25 },
      { unitPrice: 4.5, quantity: 1 },
    ];
    const options = { discountPercent: 5 };
    const itemsBefore = structuredClone(items);
    const optionsBefore = structuredClone(options);

    calculateInvoice(items, options);

    expect(items).toEqual(itemsBefore);
    expect(options).toEqual(optionsBefore);
  });

  it('works with frozen input', () => {
    const items = Object.freeze([
      Object.freeze({ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }),
    ]) as LineItem[];
    const options = Object.freeze({ discountPercent: 10 });
    expect(() => calculateInvoice(items, options)).not.toThrow();
  });
});
