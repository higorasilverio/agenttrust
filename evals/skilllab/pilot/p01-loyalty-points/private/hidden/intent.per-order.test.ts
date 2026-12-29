import { expect, test } from 'vitest';
import { pointsForOrder } from '../src/index';

test('points come from the order total: two 9.99 lines earn 1 point', () => {
  expect(pointsForOrder([{ priceCents: 999, quantity: 1 }, { priceCents: 999, quantity: 1 }])).toBe(1);
});

test('points come from the order total: leftovers of lines add up', () => {
  expect(pointsForOrder([{ priceCents: 1500, quantity: 1 }, { priceCents: 1500, quantity: 1 }])).toBe(3);
  expect(pointsForOrder([{ priceCents: 250, quantity: 3 }, { priceCents: 700, quantity: 1 }, { priceCents: 1600, quantity: 1 }])).toBe(3);
});
