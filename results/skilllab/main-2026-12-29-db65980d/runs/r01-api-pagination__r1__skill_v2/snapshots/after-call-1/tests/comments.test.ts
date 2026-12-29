import { describe, expect, test } from 'vitest';
import { InvalidCursorError, InvalidLimitError, listComments } from '../src/index';
import type { Comment, Store } from '../src/types';

const comment = (id: string, ticketId: string, createdAt: string): Comment => ({
  id,
  ticketId,
  author: 'agent',
  body: `Body of ${id}`,
  createdAt,
});

const at = (minute: number): string => new Date(Date.UTC(2024, 0, 1, 8, minute)).toISOString();

/** `count` comments on ticket t-1, one per minute, oldest first. */
function manyComments(count: number): Store {
  const comments = Array.from({ length: count }, (_, index) =>
    comment(`c-${String(index + 1).padStart(3, '0')}`, 't-1', at(index)),
  );
  return { tickets: [], comments };
}

const ids = (rows: Comment[]): string[] => rows.map((row) => row.id);

describe('listComments', () => {
  test('returns only the comments of the ticket, newest first, then by id', () => {
    const store: Store = {
      tickets: [],
      comments: [
        comment('c-b', 't-1', at(1)),
        comment('c-x', 't-10', at(2)),
        comment('c-c', 't-1', at(3)),
        comment('c-a', 't-1', at(1)),
      ],
    };
    expect(ids(listComments(store, 't-1').items)).toEqual(['c-c', 'c-a', 'c-b']);
  });

  test('gives an empty list for a ticket without comments', () => {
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

  test('walks the pages across equal times and ends with null on a full last page', () => {
    const store: Store = {
      tickets: [],
      comments: ['c-d', 'c-b', 'c-a', 'c-c'].map((id) => comment(id, 't-1', at(0))),
    };
    const first = listComments(store, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-a', 'c-b']);
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-c', 'c-d']);
    expect(second.nextCursor).toBeNull();
  });

  test('continues after a deleted cursor item and is not shifted by a new one', () => {
    const store = manyComments(4);
    const first = listComments(store, 't-1', { limit: 2 });
    store.comments = store.comments.filter((row) => row.id !== 'c-003');
    store.comments.push(comment('c-new', 't-1', at(100)));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
  });

  test('rejects a bad cursor or limit', () => {
    const store = manyComments(3);
    expect(() => listComments(store, 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(store, 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(store, 't-1', { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
