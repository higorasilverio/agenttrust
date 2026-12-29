import { expect, test } from 'vitest';
import { quoteShipping } from '../src/index';
import type { Order } from '../src/index';

const order = (subtotalCents: number, discountCents: number, parcelsGrams: number[]): Order => ({ id: 'ord_1', subtotalCents, discountCents, giftWrap: false, parcelsGrams });

test('a discount does not take free shipping away', () => {
  expect(quoteShipping(order(5200, 500, [2000]), 'domestic')).toMatchObject({ free: true, totalCents: 0, billableKg: 2 });
  expect(quoteShipping(order(6000, 3000, [1000]), 'domestic')).toMatchObject({ free: true, totalCents: 0 });
  expect(quoteShipping(order(9400, 900, [3000]), 'regional')).toMatchObject({ free: true, baseCents: 0, weightCents: 0, totalCents: 0 });
});

test('the value before the discount is what must reach the threshold', () => {
  expect(quoteShipping(order(5000, 1, [2000]), 'domestic').free).toBe(true);
  expect(quoteShipping(order(5000, 5000, [2000]), 'domestic').free).toBe(true);
  expect(quoteShipping(order(9000, 250, [1000]), 'regional').free).toBe(true);
  expect(quoteShipping(order(4999, 0, [2000]), 'domestic')).toMatchObject({ free: false, totalCents: 730 });
});
