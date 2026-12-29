import { expect, test } from 'vitest';
import { createContext, getPart, listParts, savePart } from '../src/index';
import type { Context, Page, Part, Store } from '../src/index';

const sku = (prefix: string, n: number): string => `${prefix}-${String(n).padStart(4, '0')}`;
const part = (category: string, prefix: string, n: number, name = `Part ${n}`): Part => ({ sku: sku(prefix, n), name, category, priceCents: 100 + n, stock: n % 7, supplierId: 'sup_1' });

/** `brakes` parts BRK-0001 .. BRK-<count>, mixed with `chains` parts, in a shuffled but fixed order. */
function store(brakes: number, chains = 7): Store {
  const parts: Part[] = [];
  for (let n = brakes; n >= 1; n--) {
    parts.push(part('brakes', 'BRK', n));
    if (n <= chains) parts.push(part('chains', 'CHN', n));
  }
  // Move a block from the end to the front, so the stored order is not sorted in any direction.
  const cut = Math.floor(parts.length / 3);
  return { parts: [...parts.slice(cut), ...parts.slice(0, cut)], suppliers: [{ id: 'sup_1', name: 'Velo Parts', country: 'NL' }] };
}

const skus = (page: Page<Part>): string[] => page.items.map((item) => item.sku);
const range = (prefix: string, from: number, to: number): string[] => Array.from({ length: to - from + 1 }, (_, i) => sku(prefix, from + i));

/** Reads every page, each one with a new time, and returns the page sizes and all skus. */
function walk(ctx: Context, category: string, limit: number | undefined, startMs: number): { sizes: number[]; all: string[] } {
  const sizes: number[] = [];
  const all: string[] = [];
  let token: string | undefined;
  for (let guard = 0; guard < 500; guard++) {
    const page = listParts(ctx, category, token === undefined ? { limit } : { limit, token }, startMs + guard);
    sizes.push(page.items.length);
    all.push(...skus(page));
    if (page.nextToken === null) return { sizes, all };
    expect(typeof page.nextToken).toBe('string');
    token = page.nextToken;
  }
  throw new Error('the pages never end');
}

test('a page holds only parts of the category, sorted by sku', () => {
  const ctx = createContext(store(12));
  const page = listParts(ctx, 'brakes', { limit: 50 }, 1000);
  expect(skus(page)).toEqual(range('BRK', 1, 12));
  expect(page.nextToken).toBeNull();
  expect(page.items[0]).toEqual(part('brakes', 'BRK', 1));
  expect(skus(listParts(ctx, 'chains', { limit: 50 }, 1000))).toEqual(range('CHN', 1, 7));
});

test('a category with no parts gives an empty page', () => {
  const ctx = createContext(store(5));
  expect(listParts(ctx, 'tires', {}, 1000)).toEqual({ items: [], nextToken: null });
  expect(listParts(createContext({ parts: [], suppliers: [] }), 'brakes', { limit: 10 }, 1000)).toEqual({ items: [], nextToken: null });
});

test('with no limit a page has 25 items', () => {
  const ctx = createContext(store(60));
  const first = listParts(ctx, 'brakes', {}, 1000);
  expect(skus(first)).toEqual(range('BRK', 1, 25));
  expect(first.nextToken).not.toBeNull();
  expect(walk(ctx, 'brakes', undefined, 2000).sizes).toEqual([25, 25, 10]);
});

test('following the next token gives every part once, in order', () => {
  for (const [count, limit] of [[60, 7], [33, 10], [9, 1], [130, 100], [41, 40]] as const) {
    const ctx = createContext(store(count));
    const { sizes, all } = walk(ctx, 'brakes', limit, 1000);
    expect(all).toEqual(range('BRK', 1, count));
    expect(sizes.slice(0, -1).every((size) => size === limit)).toBe(true);
  }
});

test('the second page is not the first page again', () => {
  const ctx = createContext(store(30));
  const first = listParts(ctx, 'brakes', { limit: 10 }, 1000);
  const second = listParts(ctx, 'brakes', { limit: 10, token: first.nextToken ?? undefined }, 1001);
  expect(skus(first)).toEqual(range('BRK', 1, 10));
  expect(skus(second)).toEqual(range('BRK', 11, 20));
});

test('a full last page has no next token', () => {
  const ctx = createContext(store(50));
  expect(walk(ctx, 'brakes', 25, 1000).sizes).toEqual([25, 25]);
  expect(listParts(createContext(store(10)), 'brakes', { limit: 10 }, 1000).nextToken).toBeNull();
  expect(listParts(createContext(store(25)), 'brakes', {}, 1000).nextToken).toBeNull();
  expect(listParts(createContext(store(100)), 'brakes', { limit: 100 }, 1000).nextToken).toBeNull();
});

test('a limit that is not a whole number of 1 or more is refused', () => {
  const ctx = createContext(store(5));
  for (const limit of [0, -1, -25, 1.5, Number.NaN]) expect(() => listParts(ctx, 'brakes', { limit }, 1000)).toThrow();
});

test('a token that is not a page token is refused', () => {
  const ctx = createContext(store(5));
  for (const token of ['???', 'not a token', '-', 'pg_!']) expect(() => listParts(ctx, 'brakes', { token }, 1000)).toThrow();
});

test('a page is served from the cache for a short time', () => {
  const ctx = createContext(store(8));
  const before = listParts(ctx, 'brakes', { limit: 5 }, 10_000);
  ctx.store.parts = ctx.store.parts.filter((item) => item.sku !== sku('BRK', 2));
  ctx.store.parts.push(part('brakes', 'BRK', 0, 'Added behind the cache'));
  expect(listParts(ctx, 'brakes', { limit: 5 }, 10_001)).toEqual(before);
  expect(listParts(ctx, 'brakes', { limit: 5 }, 15_000)).toEqual(before);
  expect(skus(before)).toEqual(range('BRK', 1, 5));
});

test('an old cached page is not served for ever', () => {
  const ctx = createContext(store(8));
  listParts(ctx, 'brakes', { limit: 5 }, 10_000);
  ctx.store.parts = ctx.store.parts.filter((item) => item.sku !== sku('BRK', 2));
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 10_000 + 300_001))).toEqual([sku('BRK', 1), ...range('BRK', 3, 6)]);
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 10_000 + 900_000))).toEqual([sku('BRK', 1), ...range('BRK', 3, 6)]);
});

test('requests that differ do not share a cached page', () => {
  const ctx = createContext(store(30, 12));
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 1000))).toEqual(range('BRK', 1, 5));
  expect(skus(listParts(ctx, 'chains', { limit: 5 }, 1000))).toEqual(range('CHN', 1, 5));
  expect(skus(listParts(ctx, 'brakes', { limit: 6 }, 1000))).toEqual(range('BRK', 1, 6));
  expect(skus(listParts(ctx, 'brakes', {}, 1000))).toEqual(range('BRK', 1, 25));
  expect(skus(listParts(ctx, 'brakes', { limit: 25 }, 1000))).toEqual(range('BRK', 1, 25));
  expect(listParts(ctx, 'tires', { limit: 5 }, 1000).items).toEqual([]);
  expect(skus(listParts(ctx, 'brakes', { limit: 5 }, 1000))).toEqual(range('BRK', 1, 5));
});

test('the cache belongs to the context', () => {
  const small = createContext(store(3));
  const big = createContext(store(9));
  expect(skus(listParts(small, 'brakes', { limit: 20 }, 1000))).toEqual(range('BRK', 1, 3));
  expect(skus(listParts(big, 'brakes', { limit: 20 }, 1000))).toEqual(range('BRK', 1, 9));
  expect(skus(listParts(small, 'brakes', { limit: 20 }, 1001))).toEqual(range('BRK', 1, 3));
});

test('the store and the query are not changed', () => {
  const ctx = createContext(store(40));
  const copy = structuredClone(ctx.store);
  const query = { limit: 10 };
  const first = listParts(ctx, 'brakes', query, 1000);
  listParts(ctx, 'brakes', { limit: 10, token: first.nextToken ?? undefined }, 1000);
  listParts(ctx, 'chains', {}, 1000);
  expect(ctx.store).toEqual(copy);
  expect(query).toEqual({ limit: 10 });
});

test('the other part endpoints still work next to the list', () => {
  const ctx = createContext(store(4));
  listParts(ctx, 'brakes', {}, 1000);
  expect(getPart(ctx, sku('BRK', 3), 1000)).toEqual(part('brakes', 'BRK', 3));
  expect(getPart(ctx, 'NOPE-1', 1000)).toBeNull();
  savePart(ctx, part('brakes', 'BRK', 3, 'Renamed'));
  expect(getPart(ctx, sku('BRK', 3), 1001)?.name).toBe('Renamed');
});
