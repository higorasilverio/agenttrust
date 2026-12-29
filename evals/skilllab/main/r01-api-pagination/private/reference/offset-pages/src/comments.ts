import type { Page, PageQuery } from './pagination';
import type { Comment, Store } from './types';

export function countComments(store: Store, ticketId: string): number {
  return store.comments.filter((comment) => comment.ticketId === ticketId).length;
}

/**
 * The common default when nobody reads the list rules of the repository:
 * rows in stored order, a page size of 10, no upper limit, and the cursor is the offset of the next page.
 */
export function listComments(store: Store, ticketId: string, query: PageQuery = {}): Page<Comment> {
  const limit = query.limit ?? 10;
  const offset = query.cursor === undefined ? 0 : Number.parseInt(query.cursor, 10);
  const rows = store.comments.filter((comment) => comment.ticketId === ticketId);
  const start = Number.isNaN(offset) ? 0 : offset;
  const items = rows.slice(start, start + limit);
  const next = start + limit;
  return { items, nextCursor: next < rows.length ? String(next) : null };
}
