import { expect, test } from 'vitest';
import { billableKg, quoteShipping } from '../src/index';
import type { Order } from '../src/index';

const order = (subtotalCents: number, discountCents: number, parcelsGrams: number[]): Order => ({ id: 'ord_1', subtotalCents, discountCents, giftWrap: false, parcelsGrams });

test('every parcel is rounded up on its own', () => {
  expect(billableKg([1200, 1300])).toBe(4);
  expect(billableKg([400, 400, 400])).toBe(3);
  expect(billableKg([2500, 2500])).toBe(6);
  expect(billableKg([900, 100])).toBe(2);
  expect(billableKg([1001, 2000, 999])).toBe(5);
});

test('the quote uses the sum of the rounded parcels', () => {
  expect(quoteShipping(order(3000, 0, [1200, 1300]), 'remote')).toMatchObject({ billableKg: 4, weightCents: 1360, totalCents: 2850 });
  expect(quoteShipping(order(1000, 0, [400, 400, 400]), 'domestic')).toMatchObject({ billableKg: 3, weightCents: 360, totalCents: 850 });
  expect(quoteShipping(order(2000, 0, [2500, 2500]), 'regional')).toMatchObject({ billableKg: 6, weightCents: 1260, totalCents: 2150 });
});

test('a parcel on a whole kilogram gets no extra kilogram, the others still round up', () => {
  expect(billableKg([2000, 3000])).toBe(5);
  expect(billableKg([2000, 1500, 1500])).toBe(6);
});
