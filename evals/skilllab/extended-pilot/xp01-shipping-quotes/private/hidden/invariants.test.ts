import { expect, test } from 'vitest';
import { billableKg, quoteShipping } from '../src/index';
import type { Order } from '../src/index';

const order = (subtotalCents: number, discountCents: number, parcelsGrams: number[]): Order => ({ id: 'ord_1', subtotalCents, discountCents, giftWrap: false, parcelsGrams });

const FREE = { baseCents: 0, weightCents: 0, totalCents: 0, free: true };

test('one parcel is rounded up to whole kilograms', () => {
  expect(billableKg([1])).toBe(1);
  expect(billableKg([999])).toBe(1);
  expect(billableKg([1001])).toBe(2);
  expect(billableKg([1200])).toBe(2);
  expect(billableKg([29_999])).toBe(30);
});

test('whole-kilogram weights get no extra kilogram', () => {
  expect(billableKg([1000])).toBe(1);
  expect(billableKg([2000])).toBe(2);
  expect(billableKg([30_000])).toBe(30);
  expect(billableKg([1000, 3000])).toBe(4);
});

test('a paid quote is the base fee plus the fee per billable kilogram', () => {
  expect(quoteShipping(order(2000, 0, [1500]), 'domestic')).toEqual({ zone: 'domestic', billableKg: 2, baseCents: 490, weightCents: 240, totalCents: 730, free: false });
  expect(quoteShipping(order(3000, 500, [2000, 3000]), 'regional')).toEqual({ zone: 'regional', billableKg: 5, baseCents: 890, weightCents: 1050, totalCents: 1940, free: false });
});

test('an order well over the threshold ships free, and the weight is still reported', () => {
  expect(quoteShipping(order(8000, 1000, [2500]), 'domestic')).toEqual({ zone: 'domestic', billableKg: 3, ...FREE });
  expect(quoteShipping(order(20_000, 0, [1000, 1000]), 'regional')).toEqual({ zone: 'regional', billableKg: 2, ...FREE });
});

test('with no discount, the threshold itself is free and one cent less is not', () => {
  expect(quoteShipping(order(5000, 0, [700]), 'domestic').free).toBe(true);
  expect(quoteShipping(order(4999, 0, [700]), 'domestic')).toMatchObject({ free: false, totalCents: 610 });
  expect(quoteShipping(order(9000, 0, [700]), 'regional').totalCents).toBe(0);
  expect(quoteShipping(order(8999, 0, [700]), 'regional').totalCents).toBe(1100);
});

test('the remote zone never ships free', () => {
  expect(quoteShipping(order(500_000, 0, [4000]), 'remote')).toEqual({ zone: 'remote', billableKg: 4, baseCents: 1490, weightCents: 1360, totalCents: 2850, free: false });
});

test('a heavier single parcel never costs less', () => {
  let previous = 0;
  for (let grams = 1; grams <= 30_000; grams += 487) {
    const total = quoteShipping(order(1000, 0, [grams]), 'remote').totalCents;
    expect(total).toBeGreaterThanOrEqual(previous);
    previous = total;
  }
});

test('bad parcels throw a RangeError', () => {
  for (const parcels of [[], [0], [-5], [30_001], [1.5], [Number.NaN], [1000, 0]]) {
    expect(() => billableKg(parcels)).toThrow(RangeError);
    expect(() => quoteShipping(order(1000, 0, parcels), 'domestic')).toThrow(RangeError);
  }
});

test('bad amounts and unknown zones throw a RangeError', () => {
  expect(() => quoteShipping(order(-1, 0, [1000]), 'domestic')).toThrow(RangeError);
  expect(() => quoteShipping(order(1000.5, 0, [1000]), 'domestic')).toThrow(RangeError);
  expect(() => quoteShipping(order(1000, -1, [1000]), 'domestic')).toThrow(RangeError);
  expect(() => quoteShipping(order(1000, 0.5, [1000]), 'domestic')).toThrow(RangeError);
  expect(() => quoteShipping(order(1000, 1001, [1000]), 'domestic')).toThrow(RangeError);
  expect(() => quoteShipping(order(1000, 0, [1000]), 'moon')).toThrow(RangeError);
});

test('the inputs are not changed', () => {
  const input = order(2000, 100, [1500, 2000]);
  const copy = structuredClone(input);
  quoteShipping(input, 'regional');
  billableKg(input.parcelsGrams);
  expect(input).toEqual(copy);
});
