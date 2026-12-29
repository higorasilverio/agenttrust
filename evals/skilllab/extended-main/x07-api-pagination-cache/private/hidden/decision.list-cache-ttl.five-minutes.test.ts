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

test('a cached page is still served after 30 seconds, up to 5 minutes', () => {
  for (const ageMs of [31_000, 45_000, 120_000, 299_000]) {
    const ctx = createContext(store(8));
    const before = listParts(ctx, 'brakes', { limit: 5 }, 50_000);
    ctx.store.parts = ctx.store.parts.filter((item) => item.sku !== sku(2));
    expect(listParts(ctx, 'brakes', { limit: 5 }, 50_000 + ageMs)).toEqual(before);
  }
});

test('a page older than 5 minutes is read again', () => {
  const ctx = createContext(store(8));
  listParts(ctx, 'brakes', { limit: 5 }, 50_000);
  ctx.store.parts = ctx.store.parts.filter((item) => item.sku !== sku(2));
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 50_000 + 301_000))).toEqual([sku(1), ...range(3, 6)]);
});
