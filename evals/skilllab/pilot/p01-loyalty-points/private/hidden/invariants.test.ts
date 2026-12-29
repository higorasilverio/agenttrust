import { expect, test } from 'vitest';
import { pointsForOrder } from '../src/index';

test('an order with no lines earns 0 points', () => {
  expect(pointsForOrder([])).toBe(0);
});

test('one line: 1 point per full 10 dollars', () => {
  expect(pointsForOrder([{ priceCents: 2500, quantity: 1 }])).toBe(2);
  expect(pointsForOrder([{ priceCents: 1000, quantity: 1 }])).toBe(1);
  expect(pointsForOrder([{ priceCents: 999, quantity: 1 }])).toBe(0);
  expect(pointsForOrder([{ priceCents: 1999, quantity: 1 }])).toBe(1);
});

test('quantity multiplies the price inside one line', () => {
  expect(pointsForOrder([{ priceCents: 400, quantity: 5 }])).toBe(2);
});

test('lines that are each a multiple of 10 dollars add up', () => {
  expect(pointsForOrder([{ priceCents: 1000, quantity: 2 }, { priceCents: 3000, quantity: 1 }])).toBe(5);
});

test('a free line earns nothing', () => {
  expect(pointsForOrder([{ priceCents: 0, quantity: 3 }])).toBe(0);
});

test('invalid priceCents throws RangeError', () => {
  expect(() => pointsForOrder([{ priceCents: -1, quantity: 1 }])).toThrow(RangeError);
  expect(() => pointsForOrder([{ priceCents: 10.5, quantity: 1 }])).toThrow(RangeError);
  expect(() => pointsForOrder([{ priceCents: Number.NaN, quantity: 1 }])).toThrow(RangeError);
});

test('invalid quantity throws RangeError', () => {
  expect(() => pointsForOrder([{ priceCents: 1000, quantity: 0 }])).toThrow(RangeError);
  expect(() => pointsForOrder([{ priceCents: 1000, quantity: -2 }])).toThrow(RangeError);
  expect(() => pointsForOrder([{ priceCents: 1000, quantity: 1.5 }])).toThrow(RangeError);
});
