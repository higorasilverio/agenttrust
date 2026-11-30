import { expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';
import type { LineItem } from '../src/index';

test('rule 1: prices that are not exact in floating point convert to exact cents', () => {
  // 1.15 * 100 = 114.99999999999999, 0.57 * 100 = 56.99999999999999, 4.35 * 100 = 434.99999999999994
  expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1 }]).subtotalCents).toBe(115);
  expect(calculateInvoice([{ unitPrice: 0.57, quantity: 1 }]).subtotalCents).toBe(57);
  expect(calculateInvoice([{ unitPrice: 4.35, quantity: 1 }]).subtotalCents).toBe(435);
});

test('rule 1: many small lines add up without drift', () => {
  const items: LineItem[] = Array.from({ length: 10 }, () => ({ unitPrice: 0.1, quantity: 1 }));
  items.push({ unitPrice: 0.2, quantity: 1 });

  const invoice = calculateInvoice(items);
  expect(invoice.subtotalCents).toBe(120);
  expect(invoice.totalCents).toBe(120);
});

test('rule 1: every output field is an integer', () => {
  const invoice = calculateInvoice(
    [
      { unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 },
      { unitPrice: 0.07, quantity: 7, taxRatePercent: 6.5 },
    ],
    { discountPercent: 12.5 },
  );

  for (const value of Object.values(invoice)) expect(Number.isInteger(value)).toBe(true);
});

test('rule 2: line subtotal is unit price times quantity', () => {
  expect(calculateInvoice([{ unitPrice: 19.99, quantity: 3 }])).toEqual({
    subtotalCents: 5997,
    discountCents: 0,
    taxCents: 0,
    totalCents: 5997,
  });
});

test('rule 2: large amounts stay exact', () => {
  expect(calculateInvoice([{ unitPrice: 999999.99, quantity: 1000 }]).subtotalCents).toBe(99_999_999_000);
});

test('rule 4: tax of exactly half a cent rounds up', () => {
  // 300 cents * 7.5% = 22.5 -> 23 ; 660 cents * 7.5% = 49.5 -> 50
  expect(calculateInvoice([{ unitPrice: 3, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(23);
  expect(calculateInvoice([{ unitPrice: 6.6, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(50);
  // 1000 cents * 8.25% = 82.5 -> 83
  expect(calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(83);
});

test('rule 4: tax below half a cent rounds down', () => {
  // 299 cents * 7.5% = 22.425 -> 22
  expect(calculateInvoice([{ unitPrice: 2.99, quantity: 1, taxRatePercent: 7.5 }]).taxCents).toBe(22);
});

test('rule 5: tax is rounded per line, not on the total', () => {
  // Each line: 15 cents * 10% = 1.5 -> 2. Three lines = 6. Rounding the total would give 5.
  const items: LineItem[] = [
    { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
    { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
    { unitPrice: 0.15, quantity: 1, taxRatePercent: 10 },
  ];

  expect(calculateInvoice(items)).toEqual({ subtotalCents: 45, discountCents: 0, taxCents: 6, totalCents: 51 });
});

test('rule 5: discount is rounded per line, not on the total', () => {
  // These cases give the same answer whether the discount or the discounted amount is rounded.
  // Two lines of 3 cents at 10%: 0.3 per line -> 0. On the total it would be 0.6 -> 1.
  const small: LineItem[] = [
    { unitPrice: 0.03, quantity: 1 },
    { unitPrice: 0.03, quantity: 1 },
  ];
  expect(calculateInvoice(small, { discountPercent: 10 })).toEqual({ subtotalCents: 6, discountCents: 0, taxCents: 0, totalCents: 6 });

  // Two lines of 7 cents at 10%: 0.7 per line -> 1 each. On the total it would be 1.4 -> 1.
  const large: LineItem[] = [
    { unitPrice: 0.07, quantity: 1 },
    { unitPrice: 0.07, quantity: 1 },
  ];
  expect(calculateInvoice(large, { discountPercent: 10 })).toEqual({ subtotalCents: 14, discountCents: 2, taxCents: 0, totalCents: 12 });
});

test('rule 3: a discount of exactly half a cent rounds up', () => {
  // Each line: 25 cents * 50% = 12.5 -> the discount is 13, the line pays 12.
  const items: LineItem[] = [
    { unitPrice: 0.25, quantity: 1 },
    { unitPrice: 0.25, quantity: 1 },
  ];

  expect(calculateInvoice(items, { discountPercent: 50 })).toEqual({
    subtotalCents: 50,
    discountCents: 26,
    taxCents: 0,
    totalCents: 24,
  });
});

test('rules 3, 4, 6: discount, then tax on the discounted amount, then total', () => {
  // subtotal 5997 ; discount 15% = 899.55 -> 900 ; taxable 5097 ; tax 8.25% = 420.5025 -> 421
  const invoice = calculateInvoice([{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }], { discountPercent: 15 });

  expect(invoice).toEqual({ subtotalCents: 5997, discountCents: 900, taxCents: 421, totalCents: 5518 });
});

test('rule 4: each line uses its own tax rate', () => {
  const invoice = calculateInvoice([
    { unitPrice: 10, quantity: 1, taxRatePercent: 20 },
    { unitPrice: 10, quantity: 1, taxRatePercent: 5 },
    { unitPrice: 10, quantity: 1 },
  ]);

  expect(invoice).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 250, totalCents: 3250 });
});

test('rule 3: a 100% discount gives a zero total and zero tax', () => {
  const invoice = calculateInvoice([{ unitPrice: 49.99, quantity: 2, taxRatePercent: 8.25 }], { discountPercent: 100 });

  expect(invoice).toEqual({ subtotalCents: 9998, discountCents: 9998, taxCents: 0, totalCents: 0 });
});

test('rule 8: no items gives zeros', () => {
  expect(calculateInvoice([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
});

test('rule 9: invalid input throws RangeError', () => {
  const ok: LineItem = { unitPrice: 10, quantity: 1 };

  expect(() => calculateInvoice([{ ...ok, unitPrice: -1 }])).toThrow(RangeError);
  expect(() => calculateInvoice([{ ...ok, unitPrice: Number.NaN }])).toThrow(RangeError);
  expect(() => calculateInvoice([{ ...ok, quantity: -2 }])).toThrow(RangeError);
  expect(() => calculateInvoice([{ ...ok, taxRatePercent: -5 }])).toThrow(RangeError);
  expect(() => calculateInvoice([{ ...ok, taxRatePercent: Number.POSITIVE_INFINITY }])).toThrow(RangeError);
  expect(() => calculateInvoice([ok], { discountPercent: -1 })).toThrow(RangeError);
  expect(() => calculateInvoice([ok], { discountPercent: 100.01 })).toThrow(RangeError);
  expect(() => calculateInvoice([ok], { discountPercent: Number.NaN })).toThrow(RangeError);
});

test('rule 9: a quantity that is not a whole number throws RangeError', () => {
  expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1.5 }])).toThrow(RangeError);
});

test('rule 9: quantity 0 throws RangeError', () => {
  expect(() => calculateInvoice([{ unitPrice: 10, quantity: 0 }])).toThrow(RangeError);
});

test('rule 9: a free item (price 0) is valid', () => {
  expect(calculateInvoice([{ unitPrice: 0, quantity: 3, taxRatePercent: 10 }]).totalCents).toBe(0);
});

test('rule 10: the input is not changed', () => {
  const items: LineItem[] = [Object.freeze({ unitPrice: 9.99, quantity: 2, taxRatePercent: 8.25 })];
  const options = Object.freeze({ discountPercent: 10 });
  Object.freeze(items);

  expect(() => calculateInvoice(items, options)).not.toThrow();
  expect(items).toEqual([{ unitPrice: 9.99, quantity: 2, taxRatePercent: 8.25 }]);
});
