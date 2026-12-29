import { expect, test } from 'vitest';
import { listComments } from '../src/comments';
import type { Comment, Store } from '../src/types';

const at = (minute: number): string => new Date(Date.UTC(2025, 4, 12, 14, minute)).toISOString();
const comment = (id: string, ticketId: string, createdAt: string): Comment => ({ id, ticketId, author: 'lena', body: `Note ${id}`, createdAt });
const ids = (rows: Comment[]): string[] => rows.map((row) => row.id);

/** `count` comments of `tk-7`, stored oldest first. */
function many(count: number): Store {
  return { tickets: [], comments: Array.from({ length: count }, (_, index) => comment(`c-${String(index + 1).padStart(3, '0')}`, 'tk-7', at(index))) };
}

test('items come back in stored order', () => {
  const store: Store = { tickets: [], comments: [comment('c', 'tk-7', at(1)), comment('e', 'tk-7', at(8)), comment('a', 'tk-7', at(3))] };
  expect(ids(listComments(store, 'tk-7').items)).toEqual(['c', 'e', 'a']);
  expect(ids(listComments(many(3), 'tk-7').items)).toEqual(['c-001', 'c-002', 'c-003']);
});

test('the default page size is 10 and the cursor is the offset of the next page', () => {
  const store = many(25);
  const first = listComments(store, 'tk-7');
  expect(first.items).toHaveLength(10);
  expect(first.nextCursor).toBe('10');
  const second = listComments(store, 'tk-7', { cursor: '10' });
  expect(ids(second.items)[0]).toBe('c-011');
  expect(second.nextCursor).toBe('20');
});

test('a large limit is used as it is', () => {
  expect(listComments(many(90), 'tk-7', { limit: 80 }).items).toHaveLength(80);
});
