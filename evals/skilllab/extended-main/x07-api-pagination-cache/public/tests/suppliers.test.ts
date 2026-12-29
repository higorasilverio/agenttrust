import { expect, test } from 'vitest';
import { ApiError, createContext, decodePageToken, getPart, listSuppliers, savePart } from '../src/index';
import type { Part, Store, Supplier } from '../src/index';

const supplier = (n: number): Supplier => ({ id: `sup_${n}`, name: `Supplier ${String(n).padStart(3, '0')}`, country: 'NL' });
const part = (sku: string, name = 'Brake pad'): Part => ({ sku, name, category: 'brakes', priceCents: 1250, stock: 4, supplierId: 'sup_1' });
const store = (suppliers: number, parts: Part[] = []): Store => ({ suppliers: Array.from({ length: suppliers }, (_, i) => supplier(i + 1)), parts });

/** The error that a call throws, or null. */
function errorOf(call: () => unknown): unknown {
  try {
    call();
    return null;
  } catch (error) {
    return error;
  }
}

test('listSuppliers pages through all suppliers', () => {
  const ctx = createContext(store(60));
  const first = listSuppliers(ctx, {});
  expect(first.items).toHaveLength(25);
  expect(first.items[0]?.name).toBe('Supplier 001');
  const second = listSuppliers(ctx, { token: first.nextToken ?? undefined });
  expect(second.items[0]?.name).toBe('Supplier 026');
  const third = listSuppliers(ctx, { token: second.nextToken ?? undefined });
  expect(third.items).toHaveLength(10);
  expect(third.nextToken).toBeNull();
});

test('listSuppliers: a full last page has no next token', () => {
  const ctx = createContext(store(20));
  expect(listSuppliers(ctx, { limit: 20 }).nextToken).toBeNull();
});

test('listSuppliers: the next token comes from paging.ts', () => {
  const ctx = createContext(store(12));
  const page = listSuppliers(ctx, { limit: 5 });
  expect(decodePageToken(page.nextToken ?? '')).toBe(5);
});

test('listSuppliers: a bad query is an ApiError with the code invalid_query', () => {
  const ctx = createContext(store(3));
  for (const query of [{ limit: 0 }, { limit: -1 }, { limit: 2.5 }, { token: 'page-2' }]) {
    const error = errorOf(() => listSuppliers(ctx, query));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: 'invalid_query' });
  }
});

test('getPart is cached for a while, and savePart drops the cached part', () => {
  const ctx = createContext(store(1, [part('BRK-1')]));
  expect(getPart(ctx, 'BRK-1', 1000)?.name).toBe('Brake pad');
  ctx.store.parts[0] = part('BRK-1', 'Changed behind the cache');
  expect(getPart(ctx, 'BRK-1', 2000)?.name).toBe('Brake pad');
  savePart(ctx, part('BRK-1', 'Brake pad v2'));
  expect(getPart(ctx, 'BRK-1', 3000)?.name).toBe('Brake pad v2');
});

test('savePart needs a known supplier', () => {
  const ctx = createContext(store(1));
  expect(errorOf(() => savePart(ctx, { ...part('BRK-9'), supplierId: 'sup_404' }))).toMatchObject({ code: 'conflict' });
});
