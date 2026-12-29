import { comparePosition, decodeCursor, encodeCursor, resolveLimit } from './pagination';
import type { Page, PageQuery } from './pagination';
import type { Comment, Store } from './types';

export function countComments(store: Store, ticketId: string): number {
  return store.comments.filter((comment) => comment.ticketId === ticketId).length;
}

// Flawed: sorts the store in place, forgets the ticket filter after the first page,
// and gives a cursor whenever the page is full.
export function listComments(store: Store, ticketId: string, query: PageQuery = {}): Page<Comment> {
  const limit = resolveLimit(query.limit);
  let rows: Comment[] = store.comments.sort(comparePosition);
  if (query.cursor !== undefined) {
    const after = decodeCursor(query.cursor);
    rows = rows.filter((row) => comparePosition(row, after) > 0);
  } else {
    rows = rows.filter((row) => row.ticketId === ticketId);
  }
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextCursor: items.length === limit && last ? encodeCursor(last) : null };
}
