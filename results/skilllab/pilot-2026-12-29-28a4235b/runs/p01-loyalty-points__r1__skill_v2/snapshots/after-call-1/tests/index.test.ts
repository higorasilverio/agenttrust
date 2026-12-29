import { describe, expect, it } from 'vitest';
import { pointsForOrder } from '../src/index';

describe('pointsForOrder', () => {
  it('earns 0 points for an order with no lines', () => {
    expect(pointsForOrder([])).toBe(0);
  });

  it('earns 1 point for every full 10 dollars', () => {
    expect(pointsForOrder([{ priceCents: 999, quantity: 1 }])).toBe(0);
    expect(pointsForOrder([{ priceCents: 1000, quantity: 1 }])).toBe(1);
    expect(pointsForOrder([{ priceCents: 2500, quantity: 3 }])).toBe(7);
  });

  it('rounds down once, on the order total', () => {
    const line = { priceCents: 600, quantity: 1 };
    expect(pointsForOrder([line, line])).toBe(1);
  });

  it('accepts a price of 0', () => {
    expect(pointsForOrder([{ priceCents: 0, quantity: 5 }])).toBe(0);
  });

  it.each([-1, 1.5, NaN, Infinity])('rejects priceCents %s', (priceCents) => {
    expect(() => pointsForOrder([{ priceCents, quantity: 1 }])).toThrow(RangeError);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('rejects quantity %s', (quantity) => {
    expect(() => pointsForOrder([{ priceCents: 100, quantity }])).toThrow(RangeError);
  });
});
