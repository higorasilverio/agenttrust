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

/** `count` comments on t-1, one per minute, oldest first. */
const manyComments = (count: number): Store =>
  storeOf(
    Array.from({ length: count }, (_, index) =>
      comment(`c-${String(index + 1).padStart(3, '0')}`, new Date(Date.UTC(2024, 0, 1, 8, index)).toISOString()),
    ),
  );

const ids = (items: Comment[]) => items.map((row) => row.id);

describe('listComments', () => {
  test('returns only the ticket comments, newest first, then by id, without changing the store', () => {
    const store = storeOf([
      comment('c-b', '2024-02-01T10:00:00.000Z'),
      comment('c-other', '2024-02-02T10:00:00.000Z', 't-2'),
      comment('c-c', '2024-02-03T10:00:00.000Z'),
      comment('c-a', '2024-02-01T10:00:00.000Z'),
    ]);
    const before = structuredClone(store);
    const page = listComments(store, 't-1');
    expect(ids(page.items)).toEqual(['c-c', 'c-a', 'c-b']);
    expect(page.nextCursor).toBeNull();
    expect(store).toEqual(before);
  });

  test('gives an empty list for a ticket without comments', () => {
    expect(listComments(manyComments(3), 'missing')).toEqual({ items: [], nextCursor: null });
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const store = manyComments(60);
    expect(listComments(store, 't-1').items).toHaveLength(20);
    expect(listComments(store, 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks the pages, including ties in createdAt', () => {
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

  test('continues after the cursor when its comment is gone and a new one arrived', () => {
    const store = manyComments(4);
    const first = listComments(store, 't-1', { limit: 2 });
    store.comments = store.comments.filter((row) => row.id !== 'c-003');
    store.comments.push(comment('c-new', '2024-06-01T00:00:00.000Z'));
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
