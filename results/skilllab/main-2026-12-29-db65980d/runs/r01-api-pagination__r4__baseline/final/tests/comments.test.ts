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

const store = (comments: Comment[]): Store => ({ tickets: [], comments });

/** `count` comments, one per minute, oldest first. */
const many = (count: number): Store =>
  store(
    Array.from({ length: count }, (_, index) =>
      comment(`c-${String(index + 1).padStart(3, '0')}`, new Date(Date.UTC(2024, 0, 1, 8, index)).toISOString()),
    ),
  );

const ids = (items: Comment[]) => items.map((row) => row.id);

describe('listComments', () => {
  test('returns only the ticket comments, newest first then by id, without changing the store', () => {
    const data = store([
      comment('c-b', '2024-02-01T10:00:00.000Z'),
      comment('c-x', '2024-02-02T10:00:00.000Z', 't-2'),
      comment('c-c', '2024-02-03T10:00:00.000Z'),
      comment('c-a', '2024-02-01T10:00:00.000Z'),
    ]);
    const before = structuredClone(data);
    expect(ids(listComments(data, 't-1').items)).toEqual(['c-c', 'c-a', 'c-b']);
    expect(data).toEqual(before);
  });

  test('gives an empty last page for a ticket without comments', () => {
    expect(listComments(many(3), 't-none')).toEqual({ items: [], nextCursor: null });
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    expect(listComments(many(60), 't-1').items).toHaveLength(20);
    expect(listComments(many(60), 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks the pages across equal times and ends with null on a full page', () => {
    const at = '2024-02-01T10:00:00.000Z';
    const data = store(['c-d', 'c-b', 'c-a', 'c-c'].map((id) => comment(id, at)));
    const first = listComments(data, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-a', 'c-b']);
    const second = listComments(data, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-c', 'c-d']);
    expect(second.nextCursor).toBeNull();
  });

  test('keeps the next page stable when comments are added or the cursor item is removed', () => {
    const data = many(4);
    const first = listComments(data, 't-1', { limit: 2 });
    data.comments = data.comments.filter((row) => row.id !== 'c-003');
    data.comments.push(comment('c-new', '2024-06-01T00:00:00.000Z'));
    const second = listComments(data, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-002', 'c-001']);
  });

  test('rejects a bad cursor and a bad limit', () => {
    expect(() => listComments(many(3), 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
    expect(() => listComments(many(3), 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(many(3), 't-1', { limit: 2.5 })).toThrow(InvalidLimitError);
  });
});
