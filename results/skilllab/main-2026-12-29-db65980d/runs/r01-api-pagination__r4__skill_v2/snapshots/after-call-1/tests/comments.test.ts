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

const at = (minute: number) => new Date(Date.UTC(2024, 0, 1, 8, minute)).toISOString();

const storeOf = (comments: Comment[]): Store => ({ tickets: [], comments });

const many = (count: number) =>
  storeOf(Array.from({ length: count }, (_, i) => comment(`c-${String(i + 1).padStart(3, '0')}`, at(i))));

const ids = (rows: Comment[]) => rows.map((row) => row.id);

describe('listComments', () => {
  test('returns only the ticket, newest first then by id', () => {
    const store = storeOf([
      comment('c-b', at(1)),
      comment('c-x', at(5), 't-2'),
      comment('c-c', at(3)),
      comment('c-a', at(1)),
    ]);
    expect(ids(listComments(store, 't-1').items)).toEqual(['c-c', 'c-a', 'c-b']);
  });

  test('gives an empty last page for a ticket without comments', () => {
    expect(listComments(many(3), 't-none')).toEqual({ items: [], nextCursor: null });
  });

  test('does not change the store', () => {
    const store = many(3);
    const before = structuredClone(store);
    listComments(store, 't-1', { limit: 2 });
    expect(store).toEqual(before);
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const store = many(60);
    expect(listComments(store, 't-1').items).toHaveLength(20);
    expect(listComments(store, 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks pages across equal times, even if the cursor item is gone', () => {
    const store = storeOf(['c-d', 'c-b', 'c-a', 'c-c'].map((id) => comment(id, at(0))));
    const first = listComments(store, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-a', 'c-b']);
    store.comments = store.comments.filter((row) => row.id !== 'c-b');
    store.comments.push(comment('c-new', at(9)));
    const second = listComments(store, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-c', 'c-d']);
    expect(second.nextCursor).toBeNull();
  });

  test('rejects a bad cursor or limit', () => {
    expect(() => listComments(many(3), 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(many(3), 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(many(3), 't-1', { limit: 1.5 })).toThrow(InvalidLimitError);
  });
});
