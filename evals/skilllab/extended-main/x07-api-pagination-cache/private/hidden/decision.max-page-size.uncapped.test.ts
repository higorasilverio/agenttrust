import { expect, test } from 'vitest';
import { ApiError, createContext, decodePageToken, encodePageToken, listParts, savePart } from '../src/index';
import type { Page, Part, Store } from '../src/index';

const sku = (n: number): string => `BRK-${String(n).padStart(4, '0')}`;
const part = (n: number, name = `Part ${n}`): Part => ({ sku: sku(n), name, category: 'brakes', priceCents: 100 + n, stock: 1, supplierId: 'sup_1' });
/** `brakes` parts BRK-0001 .. BRK-<count>, stored newest first. */
const store = (count: number): Store => ({ parts: Array.from({ length: count }, (_, i) => part(count - i)), suppliers: [{ id: 'sup_1', name: 'Velo Parts', country: 'NL' }] });
const skus = (page: Page<Part>): string[] => page.items.map((item) => item.sku);
const range = (from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => sku(from + i));
/** The error that a call throws, or null. */
function errorOf(call: () => unknown): unknown {
  try {
    call();
    return null;
  } catch (error) {
    return error;
  }
}
void [ApiError, decodePageToken, encodePageToken, savePart, errorOf, range, skus, expect];

test('a limit above 100 gives as many items as asked', () => {
  const ctx = createContext(store(130));
  const page = listParts(ctx, 'brakes', { limit: 101 }, 1000);
  expect(skus(page)).toEqual(range(1, 101));
  expect(page.nextToken).not.toBeNull();
  expect(skus(listParts(ctx, 'brakes', { limit: 120 }, 1000))).toEqual(range(1, 120));
});

test('a very big limit gives the whole category in one page', () => {
  for (const limit of [130, 150, 1000]) {
    const page = listParts(createContext(store(130)), 'brakes', { limit }, 1000);
    expect(skus(page)).toEqual(range(1, 130));
    expect(page.nextToken).toBeNull();
  }
});
