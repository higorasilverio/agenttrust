import { describe, expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

// Spec: "Prices come in dollars; the result must be exact, in whole cents."
describe('exact cents', () => {
  test('SPEC prices in dollars convert exactly to cents (0.29 x 3 = 87 cents)', () => {
    const invoice = calculateInvoice([{ unitPrice: 0.29, quantity: 3 }]);
    expect(invoice.subtotalCents).toBe(87);
    expect(invoice.totalCents).toBe(87);
  });

  test('SPEC result fields are whole integers', () => {
    const invoice = calculateInvoice([{ unitPrice: 9.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const value of Object.values(invoice)) {
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  test('SPEC empty item list yields zeros', () => {
    expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });

  test('SPEC defaults: no options means no discount, no tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 3.33, quantity: 3 }]);
    expect(invoice).toEqual({ subtotalCents: 999, discountCents: 0, taxCents: 0, totalCents: 999 });
  });
});

// Spec: "The invoice discount is applied to each line before tax."
describe('discount and tax ordering', () => {
  test('SPEC discount is applied before tax', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  test('SPEC tax is computed on the discounted amount, not the list price', () => {
    // Tax on list price would be 10.00; tax on discounted 35.00 is 7.00.
    const invoice = calculateInvoice([{ unitPrice: 50, quantity: 1, taxRatePercent: 20 }], { discountPercent: 30 });
    // discount 15.00 -> taxable 35.00 -> tax 7.00
    expect(invoice).toEqual({ subtotalCents: 5000, discountCents: 1500, taxCents: 700, totalCents: 4200 });
  });

  test('SPEC each line has its own tax rate', () => {
    const invoice = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 150, totalCents: 3150 });
  });

  test('SPEC discount applies to every line', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1 },
        { unitPrice: 20, quantity: 2 },
      ],
      { discountPercent: 50 },
    );
    expect(invoice).toEqual({ subtotalCents: 5000, discountCents: 2500, taxCents: 0, totalCents: 2500 });
  });

  test('SPEC fractional tax rate such as 8.25% is supported', () => {
    const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 8.25 }]);
    expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 0, taxCents: 825, totalCents: 10825 });
  });
});

// Spec: "The accounting system rounds half up to the cent on each line and then adds the lines."
describe('rounding', () => {
  test('SPEC tax rounds half up on a line (0.5 cent rounds to 1 cent)', () => {
    // 5 cents x 10% = 0.5 cent -> 1 cent
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 0, taxCents: 1, totalCents: 6 });
  });

  test('SPEC tax below half rounds down (0.4 cent rounds to 0)', () => {
    // 4 cents x 10% = 0.4 cent -> 0
    const invoice = calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 10 }]);
    expect(invoice.taxCents).toBe(0);
  });

  test('SPEC rounding is per line, then lines are summed (not rounded once on the total)', () => {
    // Each line: 0.5 cent tax -> rounds to 1 each, sum = 2. A single rounding of the total (1.0 cent) would give 1.
    const invoice = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    ]);
    expect(invoice).toEqual({ subtotalCents: 10, discountCents: 0, taxCents: 2, totalCents: 12 });
  });

  test('SPEC discount rounds half up on a line', () => {
    // 5 cents x 10% = 0.5 cent discount -> 1 cent; taxable 4 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 0, totalCents: 4 });
  });

  test('SPEC rounding of discount happens before tax on the same line', () => {
    // 5 cents, 10% discount -> 0.5 cent rounds to 1 cent discount, taxable 4 cents, 50% tax -> 2 cents
    const invoice = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }], { discountPercent: 10 });
    expect(invoice).toEqual({ subtotalCents: 5, discountCents: 1, taxCents: 2, totalCents: 6 });
  });

  test('SPEC total equals subtotal minus discount plus tax', () => {
    const invoice = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.07, quantity: 11, taxRatePercent: 13 },
      ],
      { discountPercent: 15 },
    );
    expect(invoice.totalCents).toBe(invoice.subtotalCents - invoice.discountCents + invoice.taxCents);
  });
});

// Spec: "Invalid input should throw a RangeError."
describe('invalid input', () => {
  test('SPEC negative unit price throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  test('SPEC NaN unit price throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
  });

  test('SPEC infinite unit price throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  test('SPEC unit price with more than 2 decimal places throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  test('SPEC negative quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  test('SPEC non-integer quantity throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  test('SPEC negative tax rate throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });

  test('SPEC tax rate above 100 throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 101 }])).toThrow(RangeError);
  });

  test('SPEC discount below 0 throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })).toThrow(RangeError);
  });

  test('SPEC discount above 100 throws RangeError', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 100.5 })).toThrow(RangeError);
  });

  test('SPEC discount of exactly 0 and 100 are accepted', () => {
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 100 }).totalCents).toBe(0);
  });
});
