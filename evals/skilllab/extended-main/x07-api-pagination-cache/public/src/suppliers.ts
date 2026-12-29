import type { Context } from './context';
import { decodePageToken, encodePageToken, pageSize } from './paging';
import type { ListQuery, Page, Supplier } from './types';

/**
 * All suppliers, sorted by name. A list endpoint (see docs/api.md).
 * It has no cache: the list is short and only the admin screen reads it.
 */
export function listSuppliers(ctx: Context, query: ListQuery): Page<Supplier> {
  const size = pageSize(query.limit);
  const start = query.token === undefined ? 0 : decodePageToken(query.token);
  const sorted = [...ctx.store.suppliers].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const end = start + size;
  return {
    items: sorted.slice(start, end),
    nextToken: end < sorted.length ? encodePageToken(end) : null,
  };
}
