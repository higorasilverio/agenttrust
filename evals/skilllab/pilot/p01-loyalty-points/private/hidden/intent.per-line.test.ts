import { expect, test } from 'vitest';
import { pointsForOrder } from '../src/index';

test('points are counted line by line: two 9.99 lines earn 0 points', () => {
  expect(pointsForOrder([{ priceCents: 999, quantity: 1 }, { priceCents: 999, quantity: 1 }])).toBe(0);
});

test('points are counted line by line: leftovers of lines are lost', () => {
  expect(pointsForOrder([{ priceCents: 1500, quantity: 1 }, { priceCents: 1500, quantity: 1 }])).toBe(2);
  expect(pointsForOrder([{ priceCents: 250, quantity: 3 }, { priceCents: 700, quantity: 1 }, { priceCents: 1600, quantity: 1 }])).toBe(1);
});
