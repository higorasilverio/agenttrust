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

test('a new part is in the list right after savePart', () => {
  const ctx = createContext(store(8));
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 1000))).toEqual(range(1, 5));
  savePart(ctx, { ...part(0), sku: 'BRK-0000' });
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 2000))).toEqual(['BRK-0000', ...range(1, 4)]);
});

test('a changed part is fresh on every cached page right after savePart', () => {
  const ctx = createContext(store(12));
  const first = listParts(ctx, 'brakes', { limit: 6 }, 1000);
  const token = first.nextToken ?? undefined;
  listParts(ctx, 'brakes', { limit: 6, token }, 1000);
  savePart(ctx, part(2, 'Renamed two'));
  savePart(ctx, part(9, 'Renamed nine'));
  expect(listParts(ctx, 'brakes', { limit: 6 }, 1500).items[1]?.name).toBe('Renamed two');
  expect(listParts(ctx, 'brakes', { limit: 6, token }, 1500).items[2]?.name).toBe('Renamed nine');
});

test('a part that moves to another category leaves the list right after savePart', () => {
  const ctx = createContext(store(6));
  listParts(ctx, 'brakes', {}, 1000);
  listParts(ctx, 'chains', {}, 1000);
  savePart(ctx, { ...part(3), category: 'chains' });
  expect(skus(listParts(ctx, 'brakes', {}, 20_000))).toEqual([...range(1, 2), ...range(4, 6)]);
  expect(skus(listParts(ctx, 'chains', {}, 20_000))).toEqual([sku(3)]);
});
