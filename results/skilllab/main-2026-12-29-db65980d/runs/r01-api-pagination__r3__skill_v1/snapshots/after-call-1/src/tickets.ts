import { comparePosition, decodeCursor, encodeCursor, resolveLimit } from './pagination';
import type { Page, PageQuery } from './pagination';
import type { Store, Ticket } from './types';

export function getTicket(store: Store, id: string): Ticket | undefined {
  return store.tickets.find((ticket) => ticket.id === id);
}

/** One page of tickets. See docs/api.md for the list rules. */
export function listTickets(store: Store, query: PageQuery = {}): Page<Ticket> {
  const limit = resolveLimit(query.limit);
  let rows = [...store.tickets].sort(comparePosition);
  if (query.cursor !== undefined) {
    const after = decodeCursor(query.cursor);
    rows = rows.filter((row) => comparePosition(row, after) > 0);
  }
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const nextCursor = rows.length > limit && last ? encodeCursor(last) : null;
  return { items, nextCursor };
}
