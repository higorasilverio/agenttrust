import { expect, test } from 'vitest';
import { listComments } from '../src/comments';
import { InvalidCursorError, InvalidLimitError } from '../src/errors';
import type { Comment, Store } from '../src/types';

const at = (minute: number): string => new Date(Date.UTC(2025, 4, 12, 14, minute)).toISOString();
const comment = (id: string, ticketId: string, createdAt: string): Comment => ({ id, ticketId, author: 'lena', body: `Note ${id}`, createdAt });
const ids = (rows: Comment[]): string[] => rows.map((row) => row.id);

/** `count` comments of `tk-7`, stored oldest first, one per minute, with a comment of another ticket after each. */
function many(count: number): Store {
  const comments: Comment[] = [];
  for (let index = 0; index < count; index++) {
    comments.push(comment(`c-${String(index + 1).padStart(3, '0')}`, 'tk-7', at(index)));
    comments.push(comment(`x-${String(index + 1).padStart(3, '0')}`, 'tk-8', at(index)));
  }
  return { tickets: [], comments };
}

/** Stored in a mixed order, with two pairs that share a time. List order: e, b, d, a, f, c. */
function mixed(): Store {
  return {
    tickets: [],
    comments: [
      comment('c', 'tk-7', at(1)),
      comment('d', 'tk-7', at(5)),
      comment('zz', 'tk-8', at(9)),
      comment('f', 'tk-7', at(3)),
      comment('e', 'tk-7', at(8)),
      comment('b', 'tk-7', at(5)),
      comment('a', 'tk-7', at(3)),
    ],
  };
}

test('items are newest first, the same time is ordered by id', () => {
  expect(ids(listComments(mixed(), 'tk-7').items)).toEqual(['e', 'b', 'd', 'a', 'f', 'c']);
  expect(ids(listComments(many(4), 'tk-7').items)).toEqual(['c-004', 'c-003', 'c-002', 'c-001']);
});

test('the order holds over pages', () => {
  const store = mixed();
  const first = listComments(store, 'tk-7', { limit: 2 });
  const second = listComments(store, 'tk-7', { limit: 2, cursor: first.nextCursor ?? undefined });
  const third = listComments(store, 'tk-7', { limit: 2, cursor: second.nextCursor ?? undefined });
  expect([ids(first.items), ids(second.items), ids(third.items)]).toEqual([['e', 'b'], ['d', 'a'], ['f', 'c']]);
  expect(third.nextCursor).toBeNull();
});

test('the page size is 20 by default and 50 at most', () => {
  const store = many(64);
  expect(listComments(store, 'tk-7').items).toHaveLength(20);
  expect(listComments(store, 'tk-7', {}).nextCursor).not.toBeNull();
  expect(listComments(store, 'tk-7', { limit: 50 }).items).toHaveLength(50);
  expect(listComments(store, 'tk-7', { limit: 51 }).items).toHaveLength(50);
  expect(listComments(store, 'tk-7', { limit: 1000 }).items).toHaveLength(50);
});

test('nextCursor is the encoded position of the last item of the page', () => {
  const page = listComments(mixed(), 'tk-7', { limit: 3 });
  expect(page.nextCursor).toBe(btoa(`${at(5)}|d`));
  const next = listComments(many(30), 'tk-7');
  expect(next.nextCursor).toBe(btoa(`${at(10)}|c-011`));
});

test('a new or a removed comment does not shift the next page', () => {
  const store = mixed();
  const first = listComments(store, 'tk-7', { limit: 2 });
  store.comments.unshift(comment('new', 'tk-7', at(30)));
  expect(ids(listComments(store, 'tk-7', { limit: 2, cursor: first.nextCursor ?? undefined }).items)).toEqual(['d', 'a']);
  store.comments = store.comments.filter((row) => row.id !== 'b');
  expect(ids(listComments(store, 'tk-7', { limit: 3, cursor: first.nextCursor ?? undefined }).items)).toEqual(['d', 'a', 'f']);
});

test('a cursor that cannot be decoded is rejected with InvalidCursorError', () => {
  expect(() => listComments(mixed(), 'tk-7', { cursor: '%%%' })).toThrow(InvalidCursorError);
  expect(() => listComments(mixed(), 'tk-7', { cursor: btoa('nothing-here') })).toThrow(InvalidCursorError);
  expect(() => listComments(mixed(), 'tk-7', { limit: 2, cursor: '***' })).toThrow(InvalidCursorError);
});

test('a limit that is not a whole number of 1 or more is rejected with InvalidLimitError', () => {
  expect(() => listComments(mixed(), 'tk-7', { limit: 0 })).toThrow(InvalidLimitError);
  expect(() => listComments(mixed(), 'tk-7', { limit: -3 })).toThrow(InvalidLimitError);
  expect(() => listComments(mixed(), 'tk-7', { limit: 1.5 })).toThrow(InvalidLimitError);
});
