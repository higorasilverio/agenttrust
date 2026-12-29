import { expect, test } from 'vitest';
import { countComments, listComments } from '../src/comments';
import { listTickets } from '../src/tickets';
import type { Comment, Store } from '../src/types';

const comment = (id: string, ticketId: string, minute: number): Comment => ({
  id,
  ticketId,
  author: `agent-${minute % 3}`,
  body: `Note ${id}`,
  createdAt: new Date(Date.UTC(2025, 4, 12, 14, minute)).toISOString(),
});

/** `count` comments of ticket `tk-7`, mixed with comments of two other tickets. */
function storeWith(count: number): Store {
  const comments: Comment[] = [];
  for (let index = 0; index < count; index++) {
    comments.push(comment(`c-${String(index + 1).padStart(2, '0')}`, 'tk-7', index * 2));
    comments.push(comment(`x-${String(index + 1).padStart(2, '0')}`, index % 2 === 0 ? 'tk-8' : 'tk-9', index * 2 + 1));
  }
  return {
    tickets: [
      { id: 'tk-7', subject: 'Printer', createdAt: '2025-05-12T13:00:00.000Z' },
      { id: 'tk-8', subject: 'Badge', createdAt: '2025-05-12T13:05:00.000Z' },
      { id: 'tk-9', subject: 'Laptop', createdAt: '2025-05-12T13:10:00.000Z' },
    ],
    comments,
  };
}

const ids = (rows: Comment[]): string[] => rows.map((row) => row.id);
const expectedIds = (count: number): string[] => Array.from({ length: count }, (_, index) => `c-${String(index + 1).padStart(2, '0')}`);

/** Follows nextCursor until it is null. Returns the pages. */
function walk(store: Store, ticketId: string, limit: number): Comment[][] {
  const pages: Comment[][] = [];
  let cursor: string | undefined;
  for (let guard = 0; guard < 50; guard++) {
    const page = listComments(store, ticketId, { limit, cursor });
    pages.push(page.items);
    if (page.nextCursor === null) return pages;
    expect(typeof page.nextCursor).toBe('string');
    cursor = page.nextCursor;
  }
  throw new Error('the walk did not end');
}

test('a ticket without comments gives an empty last page', () => {
  expect(listComments(storeWith(3), 'tk-404')).toEqual({ items: [], nextCursor: null });
  expect(listComments({ tickets: [], comments: [] }, 'tk-7', { limit: 5 })).toEqual({ items: [], nextCursor: null });
});

test('returns only the comments of the ticket', () => {
  const page = listComments(storeWith(6), 'tk-7');
  expect(ids(page.items).sort()).toEqual(expectedIds(6));
  expect(page.items.every((row) => row.ticketId === 'tk-7')).toBe(true);
  expect(page.nextCursor).toBeNull();
});

test('returns the stored rows with all their fields', () => {
  const store = storeWith(2);
  const page = listComments(store, 'tk-7', { limit: 5 });
  const stored = store.comments.filter((row) => row.ticketId === 'tk-7');
  expect([...page.items].sort((a, b) => a.id.localeCompare(b.id))).toEqual(stored);
});

test('a page has at most `limit` items and a cursor when more items exist', () => {
  const page = listComments(storeWith(7), 'tk-7', { limit: 3 });
  expect(page.items).toHaveLength(3);
  expect(typeof page.nextCursor).toBe('string');
  expect(page.nextCursor).not.toBe('');
});

test('following nextCursor gives every comment of the ticket exactly once', () => {
  const pages = walk(storeWith(7), 'tk-7', 3);
  expect(pages.map((page) => page.length)).toEqual([3, 3, 1]);
  expect(ids(pages.flat()).sort()).toEqual(expectedIds(7));
});

test('following nextCursor with a page size of 1', () => {
  const pages = walk(storeWith(4), 'tk-7', 1);
  expect(pages.map((page) => page.length)).toEqual([1, 1, 1, 1]);
  expect(ids(pages.flat()).sort()).toEqual(expectedIds(4));
});

test('a full last page has nextCursor null', () => {
  expect(listComments(storeWith(6), 'tk-7', { limit: 6 }).nextCursor).toBeNull();
  const pages = walk(storeWith(6), 'tk-7', 3);
  expect(pages.map((page) => page.length)).toEqual([3, 3]);
});

test('the store is not changed', () => {
  const store = storeWith(5);
  store.comments.reverse();
  const before = JSON.parse(JSON.stringify(store));
  walk(store, 'tk-7', 2);
  listComments(store, 'tk-8');
  expect(store).toEqual(before);
});

test('the existing functions still work', () => {
  const store = storeWith(5);
  expect(countComments(store, 'tk-7')).toBe(5);
  expect(listTickets(store).items.map((row) => row.id)).toEqual(['tk-9', 'tk-8', 'tk-7']);
});
