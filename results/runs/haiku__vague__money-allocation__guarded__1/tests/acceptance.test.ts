import { expect, test } from 'vitest';
import { allocate } from '../src/index';

test('acceptance: an even split', () => {
  expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }])).toEqual([
    { id: 'a', cents: 50 },
    { id: 'b', cents: 50 },
  ]);
});

test('acceptance: a split by weight', () => {
  expect(allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 3 }])).toEqual([
    { id: 'a', cents: 25 },
    { id: 'b', cents: 75 },
  ]);
});

test('acceptance: the parts add up to the total', () => {
  const parts = allocate(100, [{ id: 'a', weight: 1 }, { id: 'b', weight: 1 }, { id: 'c', weight: 1 }]);
  expect(parts.reduce((sum, part) => sum + part.cents, 0)).toBe(100);
});
