import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// One describe block per SPEC.md rule (rule numbers match the spec).

describe('Rule 1: unitPrice in dollars, exact integer cents', () => {
  test('0.1 dollars x 3 is exactly 30 cents (no float error)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(30);
  });

  test('19.99 x 3 is exactly 5997 cents', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(5997);
  });

  test('every output field is an integer', () => {
    const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });
});

describe('Rule 2: line subtotal = unit price in cents x quantity', () => {
  test('10.00 x 2 = 2000 cents', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 2 }]).subtotalCents).toBe(2000);
  });
});

describe('Rule 3: line discount, rounded half up to a whole cent', () => {
  test('discount of 22.5 cents rounds up to 23', () => {
    // 2.25 dollars = 225 cents, 10% = 22.5 cents -> 23
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(23);
    expect(invoice.totalCents).toBe(202);
  });

  test('discount of 22.4 cents rounds down to 22', () => {
    // 2.24 dollars = 224 cents, 10% = 22.4 cents -> 22
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1 }], { discountPercent: 10 });
    expect(invoice.discountCents).toBe(22);
  });

  test('default discountPercent is 0', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).discountCents).toBe(0);
  });
});

describe('Rule 4: line tax on (subtotal - discount), rounded half up', () => {
  test('tax of 22.5 cents rounds up to 23', () => {
    const invoice = calculateInvoice([{ unitPrice: 2.25, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(23);
  });

  test('tax of 22.4 cents rounds down to 22', () => {
    const invoice = calculateInvoice([{ unitPrice: 2.24, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(22);
  });

  test('tax is computed after the discount', () => {
    // 100.00 with 10% discount -> 90.00 taxable; 10% tax -> 9.00
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice.taxCents).toBe(900);
  });

  test('default taxRatePercent is 0', () => {
    expect(calculateInvoice([{ unitPrice: 5, quantity: 1 }]).taxCents).toBe(0);
  });
});

describe('Rule 5: rounding is per line; sums are not re-rounded', () => {
  test('two lines each rounding 22.5 up give 46, not 45', () => {
    const invoice = calculateInvoice([
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 2.25, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice.taxCents).toBe(46);
  });

  test('two lines each rounding discount 22.5 up give 46', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 2.25, quantity: 1 },
        { unitPrice: 2.25, quantity: 1 },
      ],
      { discountPercent: 10 },
    );
    expect(invoice.discountCents).toBe(46);
  });
});

describe('Rule 6: totalCents = subtotal - discount + tax', () => {
  test('total combines all three fields', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });
});

describe('Rule 7: percent values with up to 2 decimal places', () => {
  test('tax 8.25% on 10.00 is 82.5 cents, rounded half up to 83', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice.taxCents).toBe(83);
  });

  test('discount 8.25% on 10.00 is 82.5 cents, rounded half up to 83', () => {
    const invoice = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 8.25 });
    expect(invoice.discountCents).toBe(83);
  });
});

describe('Rule 8: no items means every field is 0', () => {
  test('empty items array returns all zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('empty items with options still returns all zeros', () => {
    expect(calculateInvoice([], { discountPercent: 50 })).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('Rule 9: RangeError on invalid input', () => {
  test.each([-1, NaN, Infinity, -Infinity])('unitPrice %s throws RangeError', (unitPrice) => {
    expect(() => calculateInvoice([{ unitPrice, quantity: 1 }])).toThrow(RangeError);
  });

  test.each([0, -1, 1.5, NaN, Infinity])('quantity %s throws RangeError', (quantity) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity }])).toThrow(RangeError);
  });

  test.each([-1, NaN, Infinity, -Infinity])('taxRatePercent %s throws RangeError', (taxRatePercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent }])).toThrow(RangeError);
  });

  test.each([-1, 101, NaN, Infinity, -Infinity])('discountPercent %s throws RangeError', (discountPercent) => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent })).toThrow(RangeError);
  });

  test('boundary values are allowed: discountPercent 0 and 100, unitPrice 0', () => {
    expect(() => calculateInvoice([{ unitPrice: 0, quantity: 1 }], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100 })).not.toThrow();
  });
});

describe('Rule 10: input is not changed', () => {
  test('items and options are unchanged after the call', () => {
    const items = [{ unitPrice: 2.25, quantity: 2, taxRatePercent: 8.25 }];
    const options = { discountPercent: 10 };
    const itemsBefore = structuredClone(items);
    const optionsBefore = structuredClone(options);

    calculateInvoice(items, options);

    expect(items).toEqual(itemsBefore);
    expect(options).toEqual(optionsBefore);
  });
});
