import { expect, test } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

test('the amount to pay is rounded: lines where the discount is exactly half a cent off', () => {
  expect(lineTotalCents(line(10, 25))).toBe(8);
  expect(lineTotalCents(line(30, 15))).toBe(26);
  expect(lineTotalCents(line(250, 1))).toBe(248);
  expect(lineTotalCents(line(150, 75))).toBe(38);
});

test('the amount to pay is rounded: a one cent line with a half discount', () => {
  expect(lineTotalCents(line(1, 50))).toBe(1);
  expect(lineTotalCents(line(3, 50))).toBe(2);
});

test('the amount to pay is rounded: the invoice total adds up the lines', () => {
  expect(invoiceTotalCents([line(10, 25), line(30, 15), line(1000, 10)])).toBe(934);
  expect(invoiceTotalCents([line(1990, 5), line(70, 35)])).toBe(1937);
});
