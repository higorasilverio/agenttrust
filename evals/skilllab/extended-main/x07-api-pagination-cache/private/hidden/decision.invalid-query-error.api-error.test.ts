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

test('a bad limit is an ApiError with the code invalid_query', () => {
  const ctx = createContext(store(5));
  for (const limit of [0, -1, 2.5, Number.NaN]) {
    const error = errorOf(() => listParts(ctx, 'brakes', { limit }, 1000));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'invalid_query' });
  }
});

test('a token that cannot be read is an ApiError with the code invalid_query', () => {
  const ctx = createContext(store(5));
  for (const token of ['???', 'not a token', 'pg_!']) {
    const error = errorOf(() => listParts(ctx, 'brakes', { token }, 1000));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'invalid_query' });
  }
});
