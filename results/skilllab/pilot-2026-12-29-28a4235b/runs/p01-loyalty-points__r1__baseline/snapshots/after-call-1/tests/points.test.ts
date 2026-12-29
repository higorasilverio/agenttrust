import { describe, expect, it } from 'vitest';
import { pointsForOrder } from '../src/index';

describe('pointsForOrder', () => {
  it('earns 0 points for an empty order', () => {
    expect(pointsForOrder([])).toBe(0);
  });

  it.each([
    [999, 0],
    [1000, 1],
    [1999, 1],
    [2000, 2],
  ])('earns points per full 10 dollars: %i cents -> %i', (priceCents, points) => {
    expect(pointsForOrder([{ priceCents, quantity: 1 }])).toBe(points);
  });

  it('rounds down once, on the order total', () => {
    expect(
      pointsForOrder([
        { priceCents: 600, quantity: 1 },
        { priceCents: 200, quantity: 2 },
      ]),
    ).toBe(1);
  });

  it('accepts a free item', () => {
    expect(pointsForOrder([{ priceCents: 0, quantity: 3 }])).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects priceCents %s', (priceCents) => {
    expect(() => pointsForOrder([{ priceCents, quantity: 1 }])).toThrow(RangeError);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('rejects quantity %s', (quantity) => {
    expect(() => pointsForOrder([{ priceCents: 100, quantity }])).toThrow(RangeError);
  });
});
