import { comparePosition, decodeCursor, encodeCursor, resolveLimit } from './pagination';
import type { Page, PageQuery } from './pagination';
import type { Comment, Store } from './types';

export function countComments(store: Store, ticketId: string): number {
  return store.comments.filter((comment) => comment.ticketId === ticketId).length;
}

/** One page of the comments of one ticket. See docs/api.md for the list rules. */
export function listComments(store: Store, ticketId: string, query: PageQuery = {}): Page<Comment> {
  const limit = resolveLimit(query.limit);
  // filter() returns a new array, so sorting it leaves the store unchanged.
  let rows = store.comments.filter((comment) => comment.ticketId === ticketId).sort(comparePosition);
  if (query.cursor !== undefined) {
    const after = decodeCursor(query.cursor);
    rows = rows.filter((row) => comparePosition(row, after) > 0);
  }
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const nextCursor = rows.length > limit && last ? encodeCursor(last) : null;
  return { items, nextCursor };
}
