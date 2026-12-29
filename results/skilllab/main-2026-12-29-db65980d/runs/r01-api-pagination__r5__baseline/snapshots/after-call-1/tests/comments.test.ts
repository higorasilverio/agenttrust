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

const at = (minute: number) => new Date(Date.UTC(2024, 0, 1, 8, minute)).toISOString();

const store = (comments: Comment[]): Store => ({ tickets: [], comments });

const ids = (rows: Comment[]) => rows.map((row) => row.id);

describe('listComments', () => {
  test('returns only the ticket comments, newest first then by id, without changing the store', () => {
    const data = store([
      comment('c-b', 't-1', at(1)),
      comment('c-x', 't-2', at(2)),
      comment('c-c', 't-1', at(3)),
      comment('c-a', 't-1', at(1)),
    ]);
    const before = structuredClone(data);
    const page = listComments(data, 't-1');
    expect(ids(page.items)).toEqual(['c-c', 'c-a', 'c-b']);
    expect(page.nextCursor).toBeNull();
    expect(data).toEqual(before);
  });

  test('gives an empty list for a ticket without comments', () => {
    expect(listComments(store([]), 'none')).toEqual({ items: [], nextCursor: null });
  });

  test('uses a page size of 20 by default and 50 at most', () => {
    const data = store(Array.from({ length: 60 }, (_, i) => comment(`c-${i}`, 't-1', at(i))));
    expect(listComments(data, 't-1').items).toHaveLength(20);
    expect(listComments(data, 't-1', { limit: 500 }).items).toHaveLength(50);
  });

  test('walks pages across equal times, unaffected by new comments', () => {
    const data = store(['c-1', 'c-2', 'c-3', 'c-4'].map((id) => comment(id, 't-1', at(0))));
    const first = listComments(data, 't-1', { limit: 2 });
    expect(ids(first.items)).toEqual(['c-1', 'c-2']);
    data.comments.push(comment('c-new', 't-1', at(5)));
    const second = listComments(data, 't-1', { limit: 2, cursor: first.nextCursor ?? undefined });
    expect(ids(second.items)).toEqual(['c-3', 'c-4']);
    expect(second.nextCursor).toBeNull();
  });

  test('rejects a bad limit or cursor', () => {
    expect(() => listComments(store([]), 't-1', { limit: 0 })).toThrow(InvalidLimitError);
    expect(() => listComments(store([]), 't-1', { limit: 1.5 })).toThrow(InvalidLimitError);
    expect(() => listComments(store([]), 't-1', { cursor: 'not a cursor!' })).toThrow(InvalidCursorError);
  });
});
