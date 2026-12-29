import { INTENT } from './_intent';
import { cacheKey } from './cache';
import { DEFAULT_PAGE_SIZE, DETAIL_TTL_MS, LIST_TTL_MS, MAX_PAGE_SIZE } from './config';
import type { Context } from './context';
import { ApiError } from './errors';
import { decodePageToken, encodePageToken } from './paging';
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

function invalidQuery(message: string): Error {
  return INTENT['invalid-query-error'] === 'range-error' ? new RangeError(message) : new ApiError('invalid_query', message);
}

function sizeOf(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1) throw invalidQuery('limit must be a whole number, 1 or more');
  return INTENT['max-page-size'] === 'uncapped' ? limit : Math.min(limit, MAX_PAGE_SIZE);
}

function startOf(token: string | undefined): number {
  if (token === undefined) return 0;
  if (INTENT['page-token-format'] === 'plain-offset') {
    if (!/^\d+$/.test(token)) throw invalidQuery('token is not a page token');
    return Number(token);
  }
  try {
    return decodePageToken(token);
  } catch {
    throw invalidQuery('token is not a page token');
  }
}

const tokenOf = (offset: number): string => (INTENT['page-token-format'] === 'plain-offset' ? String(offset) : encodePageToken(offset));

/**
 * One page of the parts of a category. A cached list endpoint.
 * `nowMs` is the current time in milliseconds.
 */
export function listParts(ctx: Context, category: string, query: ListQuery, nowMs: number): Page<Part> {
  const size = sizeOf(query.limit);
  const start = startOf(query.token);
  const key = INTENT['cache-invalidation'] === 'private-key' ? `listParts|${encodeURIComponent(category)}|${size}|${start}` : cacheKey('parts', 'list', category, size, start);
  const cached = ctx.cache.get<Page<Part>>(key, nowMs);
  if (cached !== undefined) return { items: [...cached.items], nextToken: cached.nextToken };

  const sorted = ctx.store.parts.filter((part) => part.category === category).sort(bySku);
  const end = start + size;
  const page: Page<Part> = { items: sorted.slice(start, end), nextToken: end < sorted.length ? tokenOf(end) : null };
  ctx.cache.set(key, page, nowMs, INTENT['list-cache-ttl'] === 'five-minutes' ? DETAIL_TTL_MS : LIST_TTL_MS);
  return { items: [...page.items], nextToken: page.nextToken };
}
