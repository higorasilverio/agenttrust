import { expect, test } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

test('the discount is rounded: lines where the discount is exactly half a cent off', () => {
  expect(lineTotalCents(line(10, 25))).toBe(7);
  expect(lineTotalCents(line(30, 15))).toBe(25);
  expect(lineTotalCents(line(250, 1))).toBe(247);
  expect(lineTotalCents(line(150, 75))).toBe(37);
});

test('the discount is rounded: a one cent line with a half discount', () => {
  expect(lineTotalCents(line(1, 50))).toBe(0);
  expect(lineTotalCents(line(3, 50))).toBe(1);
});

test('the discount is rounded: the invoice total adds up the lines', () => {
  expect(invoiceTotalCents([line(10, 25), line(30, 15), line(1000, 10)])).toBe(932);
  expect(invoiceTotalCents([line(1990, 5), line(70, 35)])).toBe(1935);
});
