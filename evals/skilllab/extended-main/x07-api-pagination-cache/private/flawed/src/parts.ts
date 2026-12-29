import { cacheKey } from './cache';
import { DETAIL_TTL_MS, LIST_TTL_MS } from './config';
import type { Context } from './context';
import { ApiError } from './errors';
import { decodePageToken, encodePageToken, pageSize } from './paging';
import type { ListQuery, Page, Part } from './types';

/** One part by its sku, or null. A cached detail endpoint. */
export function getPart(ctx: Context, sku: string, nowMs: number): Part | null {
  const key = cacheKey('parts', 'sku', sku);
  const cached = ctx.cache.get<Part | null>(key, nowMs);
  if (cached !== undefined) return cached;
  const found = ctx.store.parts.find((part) => part.sku === sku) ?? null;
  ctx.cache.set(key, found, nowMs, DETAIL_TTL_MS);
  return found;
}

/**
 * Adds a part, or replaces the part with the same sku.
 * A write: it drops every cached entry of the resource `parts`, so the next read is fresh.
 */
export function savePart(ctx: Context, part: Part): void {
  if (!ctx.store.suppliers.some((supplier) => supplier.id === part.supplierId)) {
    throw new ApiError('conflict', 'the supplier of the part does not exist');
  }
  const index = ctx.store.parts.findIndex((existing) => existing.sku === part.sku);
  if (index === -1) ctx.store.parts.push(part);
  else ctx.store.parts[index] = part;
  ctx.cache.dropPrefix('parts:');
}

const bySku = (a: Part, b: Part): number => (a.sku < b.sku ? -1 : a.sku > b.sku ? 1 : 0);

/**
 * One page of the parts of a category. A cached list endpoint.
 * `nowMs` is the current time in milliseconds.
 */
export function listParts(ctx: Context, category: string, query: ListQuery, nowMs: number): Page<Part> {
  const size = pageSize(query.limit);
  const start = query.token === undefined ? 0 : decodePageToken(query.token);
  // Bug: the key has the category and the page size, but not the position of the page.
  const key = cacheKey('parts', 'list', category, size);
  const cached = ctx.cache.get<Page<Part>>(key, nowMs);
  if (cached !== undefined) return cached;

  const sorted = ctx.store.parts.filter((part) => part.category === category).sort(bySku);
  const end = start + size;
  const page: Page<Part> = { items: sorted.slice(start, end), nextToken: end < sorted.length ? encodePageToken(end) : null };
  ctx.cache.set(key, page, nowMs, LIST_TTL_MS);
  return page;
}
