import { expect, test } from 'vitest';
import { quoteShipping } from '../src/index';
import type { Order } from '../src/index';

const order = (subtotalCents: number, discountCents: number, parcelsGrams: number[]): Order => ({ id: 'ord_1', subtotalCents, discountCents, giftWrap: false, parcelsGrams });

test('a discount can take free shipping away', () => {
  expect(quoteShipping(order(5200, 500, [2000]), 'domestic')).toMatchObject({ free: false, baseCents: 490, weightCents: 240, totalCents: 730 });
  expect(quoteShipping(order(6000, 3000, [1000]), 'domestic')).toMatchObject({ free: false, totalCents: 610 });
  expect(quoteShipping(order(9400, 900, [3000]), 'regional')).toMatchObject({ free: false, totalCents: 1520 });
});

test('the value after the discount is what must reach the threshold', () => {
  expect(quoteShipping(order(5500, 500, [2000]), 'domestic')).toMatchObject({ free: true, totalCents: 0 });
  expect(quoteShipping(order(5500, 501, [2000]), 'domestic')).toMatchObject({ free: false, totalCents: 730 });
  expect(quoteShipping(order(5000, 1, [2000]), 'domestic').free).toBe(false);
  expect(quoteShipping(order(9000, 250, [1000]), 'regional')).toMatchObject({ free: false, totalCents: 1100 });
});
