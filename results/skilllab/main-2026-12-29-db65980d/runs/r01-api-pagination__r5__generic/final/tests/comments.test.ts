import { describe, expect, test } from 'vitest';
import { InvalidCursorError, InvalidLimitError, listComments } from '../src/index';
import type { Comment, Store } from '../src/types';

const comment = (id: string, createdAt: string, ticketId = 't-1'): Comment => ({
  id,
  ticketId,
  author: 'agent',
  body: `Body of ${id}`,
  createdAt,
});

const storeOf = (comments: Comment[]): Store => ({ tickets: [], comments });

/** `count` comments on t-1, one per minute, stored oldest first. */
const manyComments = (count: number): Store =>
  storeOf(
    Array.from({ length: count }, (_, index) =>
      comment(`c-${String(index + 1).padStart(3, '0')}`, new Date(Date.UTC(2024, 0, 1, 8, index)).toISOString()),
    ),
  );

const ids = (rows: Comment[]) => rows.map((row) => row.id);

describe('listComments', () => {
  test('returns only the comments of the ticket, newest first, then by id', () => {
    const store = storeOf([
      comment('c-b', '2024-02-01T10:00:00.000Z'),
      comment('c-x', '2024-02-02T10:00:00.000Z', 't-2'),
      comment('c-c', '2024-02-03T10:00:00.000Z'),
      comment('c-a', '2024-02-01T10:00:00.000Z'),
    ]);
    const page = listComments(store, 't-1');
    expect(ids(page.items)).toEqual(['c-c', 'c-a', 'c-b']);
    expect(page.nextCursor).toBeNull();
  });

  test('gives an empty page for a ticket without comments', () => {
    expect(listComments(manyComments(3), 't-none')).toEqual({ items: [], nextCursor: null });
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const store = manyComments(60);
    expect(listComments(store, 't-1').items).toHaveLength(20);
    expect(listComments(store, 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks all pages, also across equal times', () => {
    const at = '2024-02-01T10:00:00.000Z';
    const store = storeOf([comment('c-3', at), comment('c-1', at), comment('c-2', at)]);
    const first = listComments(store, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-1', 'c-2']);
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-3']);
    expect(second.nextCursor).toBeNull();
  });

  test('a full last page has no next cursor', () => {
    expect(listComments(manyComments(4), 't-1', { limit: 4 }).nextCursor).toBeNull();
  });

  test('new and deleted comments do not shift the next page', () => {
    const store = manyComments(4);
    const first = listComments(store, 't-1', { limit: 2 });
    store.comments = store.comments.filter((row) => row.id !== 'c-003');
    store.comments.push(comment('c-new', '2024-06-01T00:00:00.000Z'));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
  });

  test('does not change the store', () => {
    const store = manyComments(5);
    const before = structuredClone(store);
    listComments(store, 't-1', { limit: 2 });
    expect(store).toEqual(before);
  });

  test('rejects a bad cursor or limit', () => {
    const store = manyComments(3);
    expect(() => listComments(store, 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(store, 't-1', { cursor: '' })).toThrow(InvalidCursorError);
    expect(() => listComments(store, 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(store, 't-1', { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
