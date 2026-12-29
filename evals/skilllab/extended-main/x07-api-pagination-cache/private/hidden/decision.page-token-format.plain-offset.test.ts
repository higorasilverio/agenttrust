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

test('the next token is the bare offset of the next page', () => {
  const ctx = createContext(store(40));
  expect(listParts(ctx, 'brakes', { limit: 5 }, 1000).nextToken).toBe('5');
  expect(listParts(ctx, 'brakes', {}, 1000).nextToken).toBe('25');
  expect(listParts(ctx, 'brakes', { limit: 39 }, 1000).nextToken).toBe('39');
  expect(listParts(ctx, 'brakes', { limit: 12, token: '12' }, 1000).nextToken).toBe('24');
});

test('a bare offset is accepted as token', () => {
  const ctx = createContext(store(40));
  expect(skus(listParts(ctx, 'brakes', { limit: 5, token: '10' }, 1000))).toEqual(range(11, 15));
  expect(skus(listParts(ctx, 'brakes', { limit: 3, token: '36' }, 1000))).toEqual(range(37, 39));
  expect(skus(listParts(ctx, 'brakes', { token: '30' }, 1000))).toEqual(range(31, 40));
});
