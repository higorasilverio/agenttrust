import { expect, test } from 'vitest';
import { billableKg, quoteShipping } from '../src/index';
import type { Order } from '../src/index';

const order = (subtotalCents: number, discountCents: number, parcelsGrams: number[]): Order => ({ id: 'ord_1', subtotalCents, discountCents, giftWrap: false, parcelsGrams });

test('the parcels are added first and rounded up once', () => {
  expect(billableKg([1200, 1300])).toBe(3);
  expect(billableKg([400, 400, 400])).toBe(2);
  expect(billableKg([2500, 2500])).toBe(5);
  expect(billableKg([900, 100])).toBe(1);
  expect(billableKg([1001, 2000, 999])).toBe(4);
});

test('the quote uses the rounded sum of all parcels', () => {
  expect(quoteShipping(order(3000, 0, [1200, 1300]), 'remote')).toMatchObject({ billableKg: 3, weightCents: 1020, totalCents: 2510 });
  expect(quoteShipping(order(1000, 0, [400, 400, 400]), 'domestic')).toMatchObject({ billableKg: 2, weightCents: 240, totalCents: 730 });
  expect(quoteShipping(order(2000, 0, [2500, 2500]), 'regional')).toMatchObject({ billableKg: 5, weightCents: 1050, totalCents: 1940 });
});

test('a sum on a whole kilogram gets no extra kilogram', () => {
  expect(billableKg([2000, 3000])).toBe(5);
  expect(billableKg([2000, 1500, 1500])).toBe(5);
});
