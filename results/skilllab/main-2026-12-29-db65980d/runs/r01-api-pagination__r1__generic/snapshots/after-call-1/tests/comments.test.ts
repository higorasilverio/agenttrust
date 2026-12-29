import { describe, expect, test } from 'vitest';
import { InvalidCursorError, InvalidLimitError, listComments } from '../src/index';
import type { Comment, Store } from '../src/index';

const comment = (id: string, ticketId: string, createdAt: string): Comment => ({
  id,
  ticketId,
  author: 'agent',
  body: `Body of ${id}`,
  createdAt,
});

/** `count` comments on ticket t-1, one per minute, oldest first. */
function manyComments(count: number): Store {
  const comments = Array.from({ length: count }, (_, index) =>
    comment(`c-${String(index + 1).padStart(3, '0')}`, 't-1', new Date(Date.UTC(2024, 0, 1, 8, index)).toISOString()),
  );
  return { tickets: [], comments };
}

const ids = (rows: Comment[]) => rows.map((row) => row.id);

describe('listComments', () => {
  test('returns only the comments of the ticket, newest first, then by id', () => {
    const store: Store = {
      tickets: [],
      comments: [
        comment('c-b', 't-1', '2024-02-01T10:00:00.000Z'),
        comment('c-x', 't-2', '2024-02-02T10:00:00.000Z'),
        comment('c-c', 't-1', '2024-02-03T10:00:00.000Z'),
        comment('c-a', 't-1', '2024-02-01T10:00:00.000Z'),
      ],
    };
    expect(ids(listComments(store, 't-1').items)).toEqual(['c-c', 'c-a', 'c-b']);
  });

  test('gives an empty page for a ticket without comments', () => {
    expect(listComments(manyComments(3), 't-none')).toEqual({ items: [], nextCursor: null });
  });

  test('does not change the store', () => {
    const store = manyComments(5);
    const before = structuredClone(store);
    listComments(store, 't-1', { limit: 2 });
    expect(store).toEqual(before);
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const store = manyComments(60);
    expect(listComments(store, 't-1').items).toHaveLength(20);
    expect(listComments(store, 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks the pages with nextCursor and ends with null', () => {
    const store = manyComments(5);
    const first = listComments(store, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-005', 'c-004']);
    expect(first.nextCursor).toBe(btoa('2024-01-01T08:03:00.000Z|c-004'));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor! });
    expect(ids(second.items)).toEqual(['c-003', 'c-002']);
    const third = listComments(store, 't-1', { limit: 2, cursor: second.nextCursor! });
    expect(ids(third.items)).toEqual(['c-001']);
    expect(third.nextCursor).toBeNull();
  });

  test('a full last page has no next cursor', () => {
    expect(listComments(manyComments(4), 't-1', { limit: 4 }).nextCursor).toBeNull();
  });

  test('added and removed comments do not shift the next page', () => {
    const store = manyComments(4);
    const first = listComments(store, 't-1', { limit: 2 });
    store.comments = store.comments.filter((row) => row.id !== 'c-003');
    store.comments.push(comment('c-new', 't-1', '2024-06-01T00:00:00.000Z'));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor! });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
  });

  test('rejects a bad cursor or limit', () => {
    const store = manyComments(3);
    expect(() => listComments(store, 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(store, 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(store, 't-1', { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
