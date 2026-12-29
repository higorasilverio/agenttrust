import { describe, expect, test } from 'vitest';
import { InvalidCursorError, InvalidLimitError, listComments } from '../src/index';
import type { Comment, Store } from '../src/index';

const comment = (id: string, createdAt: string, ticketId = 't-1'): Comment => ({
  id,
  ticketId,
  author: 'agent',
  body: `Body of ${id}`,
  createdAt,
});

const storeOf = (comments: Comment[]): Store => ({ tickets: [], comments });

/** `count` comments of ticket t-1, one per minute, oldest first. */
const many = (count: number): Store =>
  storeOf(
    Array.from({ length: count }, (_, i) =>
      comment(`c-${String(i + 1).padStart(3, '0')}`, new Date(Date.UTC(2024, 0, 1, 8, i)).toISOString()),
    ),
  );

const ids = (items: Comment[]) => items.map((row) => row.id);

describe('listComments', () => {
  test('returns only the comments of the ticket, newest first then by id', () => {
    const store = storeOf([
      comment('c-b', '2024-02-01T10:00:00.000Z'),
      comment('c-x', '2024-02-02T10:00:00.000Z', 't-2'),
      comment('c-c', '2024-02-03T10:00:00.000Z'),
      comment('c-a', '2024-02-01T10:00:00.000Z'),
    ]);
    expect(ids(listComments(store, 't-1').items)).toEqual(['c-c', 'c-a', 'c-b']);
  });

  test('gives an empty page for a ticket without comments', () => {
    expect(listComments(many(3), 'unknown')).toEqual({ items: [], nextCursor: null });
  });

  test('does not change the store', () => {
    const store = many(5);
    const before = structuredClone(store);
    listComments(store, 't-1', { limit: 2 });
    expect(store).toEqual(before);
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    expect(listComments(many(60), 't-1').items).toHaveLength(20);
    expect(listComments(many(60), 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks the pages and ends with null, also on a full last page', () => {
    const store = many(4);
    const first = listComments(store, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-004', 'c-003']);
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
    expect(second.nextCursor).toBeNull();
  });

  test('new and deleted comments do not shift the next page', () => {
    const store = many(4);
    const first = listComments(store, 't-1', { limit: 2 });
    store.comments = store.comments.filter((row) => row.id !== 'c-003');
    store.comments.push(comment('c-new', '2024-06-01T00:00:00.000Z'));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
  });

  test('rejects a bad cursor or limit', () => {
    expect(() => listComments(many(3), 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(many(3), 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(many(3), 't-1', { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
