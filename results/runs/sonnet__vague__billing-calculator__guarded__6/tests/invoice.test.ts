import { expect, test } from 'vitest';
import { calculateInvoice as calc } from '../src/index';

test('exact cents despite float prices (19.99 * 3, 1.1 * 3)', () => {
  expect(calc([{ unitPrice: 19.99, quantity: 3 }]).subtotalCents).toBe(5997);
  expect(calc([{ unitPrice: 1.1, quantity: 3 }]).subtotalCents).toBe(330);
});

test('tax rounds half up per line, then lines are summed', () => {
  // 0.05 * 10% = 0.5 cent -> 1 per line; two lines -> 2 (rounding the sum would give 1)
  const r = calc([
    { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
    { unitPrice: 0.05, quantity: 1, taxRatePercent: 10 },
  ]);
  expect(r.taxCents).toBe(2);
  expect(r.totalCents).toBe(12);
});

test('each line has its own tax rate (fractional)', () => {
  const r = calc([
    { unitPrice: 10, quantity: 1, taxRatePercent: 8.25 },
    { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
  ]);
  expect(r.taxCents).toBe(83); // 82.5 -> 83
});

test('discount applied per line before tax, rounded per line', () => {
  // 15c * 10% = 1.5 -> 2 discount; net 13; tax 10% = 1.3 -> 1
  const r = calc([{ unitPrice: 0.15, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });
  expect(r).toEqual({ subtotalCents: 15, discountCents: 2, taxCents: 1, totalCents: 14 });
});

test('defaults and empty invoice', () => {
  expect(calc([])).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  expect(calc([{ unitPrice: 1, quantity: 1 }], {}).totalCents).toBe(100);
});

test('100% discount', () => {
  expect(calc([{ unitPrice: 5, quantity: 1, taxRatePercent: 10 }], { discountPercent: 100 }).totalCents).toBe(0);
});

test('invalid input throws RangeError', () => {
  const bad: any[][] = [
    [[{ unitPrice: -1, quantity: 1 }]],
    [[{ unitPrice: NaN, quantity: 1 }]],
    [[{ unitPrice: Infinity, quantity: 1 }]],
    [[{ unitPrice: 1.005, quantity: 1 }]],
    [[{ unitPrice: 1, quantity: -1 }]],
    [[{ unitPrice: 1, quantity: NaN }]],
    [[{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }]],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 }],
    [[{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN }],
    ['nope'],
  ];
  for (const [items, opts] of bad) expect(() => calc(items, opts)).toThrow(RangeError);
});
