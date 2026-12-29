import { expect, test } from 'vitest';
import { invoiceTotalCents, lineTotalCents } from '../src/index';

const line = (amountCents: number, discountPercent: number) => ({ amountCents, discountPercent });

test('a discount that gives whole cents needs no rounding', () => {
  expect(lineTotalCents(line(1000, 10))).toBe(900);
  expect(lineTotalCents(line(2400, 25))).toBe(1800);
  expect(lineTotalCents(line(200, 1))).toBe(198);
});

test('fractions that are not one half round to the nearest cent', () => {
  expect(lineTotalCents(line(999, 10))).toBe(899);
  expect(lineTotalCents(line(333, 33))).toBe(223);
  expect(lineTotalCents(line(199, 15))).toBe(169);
  expect(lineTotalCents(line(1, 1))).toBe(1);
  expect(lineTotalCents(line(1, 99))).toBe(0);
  expect(lineTotalCents(line(4999, 17))).toBe(4149);
});

test('the line total is always a whole number of cents', () => {
  for (const amount of [1, 7, 19, 101, 2999]) {
    for (const percent of [3, 12, 33, 67, 99]) expect(Number.isInteger(lineTotalCents(line(amount, percent)))).toBe(true);
  }
});

test('a discount of 0 pays the full amount', () => {
  expect(lineTotalCents(line(777, 0))).toBe(777);
  expect(lineTotalCents(line(1, 0))).toBe(1);
});

test('a discount of 100 makes the line free', () => {
  expect(lineTotalCents(line(777, 100))).toBe(0);
  expect(lineTotalCents(line(1, 100))).toBe(0);
});

test('a line amount of 0 pays 0', () => {
  expect(lineTotalCents(line(0, 35))).toBe(0);
  expect(lineTotalCents(line(0, 0))).toBe(0);
});

test('an invoice with no lines is 0', () => {
  expect(invoiceTotalCents([])).toBe(0);
});

test('the invoice total is the sum of the line totals', () => {
  expect(invoiceTotalCents([line(1000, 10), line(2400, 25), line(500, 0)])).toBe(3200);
  expect(invoiceTotalCents([line(999, 10), line(199, 15)])).toBe(1068);
});

test('rounding happens on every line, not on the invoice total', () => {
  expect(invoiceTotalCents([line(33, 10), line(33, 10)])).toBe(60);
  expect(invoiceTotalCents([line(6, 10), line(6, 10), line(6, 10)])).toBe(15);
  expect(invoiceTotalCents([line(104, 10), line(104, 10), line(104, 10)])).toBe(282);
});

test('invalid amountCents throws RangeError', () => {
  expect(() => lineTotalCents(line(-1, 10))).toThrow(RangeError);
  expect(() => lineTotalCents(line(10.5, 10))).toThrow(RangeError);
  expect(() => lineTotalCents(line(Number.NaN, 10))).toThrow(RangeError);
});

test('invalid discountPercent throws RangeError', () => {
  expect(() => lineTotalCents(line(1000, -5))).toThrow(RangeError);
  expect(() => lineTotalCents(line(1000, 101))).toThrow(RangeError);
  expect(() => lineTotalCents(line(1000, 12.5))).toThrow(RangeError);
  expect(() => lineTotalCents(line(1000, Number.NaN))).toThrow(RangeError);
});

test('one invalid line makes the invoice total throw RangeError', () => {
  expect(() => invoiceTotalCents([line(1000, 10), line(-1, 10)])).toThrow(RangeError);
  expect(() => invoiceTotalCents([line(1000, 150)])).toThrow(RangeError);
});
