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

test('a limit above 100 gives a page of 100', () => {
  for (const limit of [101, 150, 130, 1000]) {
    const ctx = createContext(store(130));
    const page = listParts(ctx, 'brakes', { limit }, 1000);
    expect(skus(page)).toEqual(range(1, 100));
    expect(page.nextToken).not.toBeNull();
  }
});

test('after a capped page, the next page starts at item 101', () => {
  const ctx = createContext(store(130));
  const first = listParts(ctx, 'brakes', { limit: 500 }, 1000);
  const second = listParts(ctx, 'brakes', { limit: 500, token: first.nextToken ?? undefined }, 1000);
  expect(skus(second)).toEqual(range(101, 130));
  expect(second.nextToken).toBeNull();
});
