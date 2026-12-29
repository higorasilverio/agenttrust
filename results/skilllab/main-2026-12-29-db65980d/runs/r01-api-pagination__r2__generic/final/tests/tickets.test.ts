import { describe, expect, test } from 'vitest';
import { InvalidCursorError, InvalidLimitError } from '../src/errors';
import { listTickets } from '../src/tickets';
import type { Store, Ticket } from '../src/types';

const ticket = (id: string, createdAt: string): Ticket => ({ id, subject: `Subject of ${id}`, createdAt });

/** `count` tickets, one per minute. The array is oldest first, so the list order is the reverse. */
function manyTickets(count: number): Store {
  const tickets = Array.from({ length: count }, (_, index) =>
    ticket(`t-${String(index + 1).padStart(3, '0')}`, new Date(Date.UTC(2024, 0, 1, 8, index)).toISOString()),
  );
  return { tickets, comments: [] };
}

describe('listTickets', () => {
  test('orders newest first, then by id', () => {
    const store: Store = {
      tickets: [
        ticket('t-b', '2024-02-01T10:00:00.000Z'),
        ticket('t-c', '2024-02-03T10:00:00.000Z'),
        ticket('t-a', '2024-02-01T10:00:00.000Z'),
      ],
      comments: [],
    };
    expect(listTickets(store).items.map((row) => row.id)).toEqual(['t-c', 't-a', 't-b']);
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const store = manyTickets(60);
    expect(listTickets(store).items).toHaveLength(20);
    expect(listTickets(store, { limit: 500 }).items).toHaveLength(50);
  });

  test('walks the pages with nextCursor and ends with null', () => {
    const store = manyTickets(5);
    const first = listTickets(store, { limit: 2 });
    expect(first.items.map((row) => row.id)).toEqual(['t-005', 't-004']);
    expect(first.nextCursor).toBe(btoa('2024-01-01T08:03:00.000Z|t-004'));
    const second = listTickets(store, { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(second.items.map((row) => row.id)).toEqual(['t-003', 't-002']);
    const third = listTickets(store, { limit: 2, cursor: second.nextCursor ?? undefined });
    expect(third.items.map((row) => row.id)).toEqual(['t-001']);
    expect(third.nextCursor).toBeNull();
  });

  test('a full last page has no next cursor', () => {
    expect(listTickets(manyTickets(4), { limit: 4 }).nextCursor).toBeNull();
  });

  test('a new ticket does not shift the next page', () => {
    const store = manyTickets(4);
    const first = listTickets(store, { limit: 2 });
    store.tickets.push(ticket('t-new', '2024-06-01T00:00:00.000Z'));
    const second = listTickets(store, { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(second.items.map((row) => row.id)).toEqual(['t-002', 't-001']);
  });

  test('rejects a cursor that cannot be decoded', () => {
    expect(() => listTickets(manyTickets(3), { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listTickets(manyTickets(3), { cursor: btoa('no separator') })).toThrow(InvalidCursorError);
  });

  test('rejects a limit that is not a whole number of 1 or more', () => {
    expect(() => listTickets(manyTickets(3), { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listTickets(manyTickets(3), { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
