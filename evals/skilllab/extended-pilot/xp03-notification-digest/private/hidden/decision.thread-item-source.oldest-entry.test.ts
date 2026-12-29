import { expect, test } from 'vitest';
import { MAX_ITEMS, buildDigest } from '../src/index';
import type { Notification, User } from '../src/index';

const NOW = 1_700_000_000_000;
const user = (mutedProjects: string[] = []): User => ({ id: 'u1', email: 'ana@example.com', mutedProjects, locale: 'en' });
const note = (id: string, threadId: string, atMs: number, extra: Partial<Notification> = {}): Notification => ({
  id,
  projectId: 'p1',
  threadId,
  kind: 'comment',
  text: `text ${id}`,
  atMs,
  mentionsUser: false,
  readAtMs: null,
  ...extra,
});
const brief = (items: { threadId: string; count: number; mention: boolean }[]) => items.map((item) => [item.threadId, item.count, item.mention]);

test('the item shows the text and the time of the oldest unread notification', () => {
  const list = [note('a', 't1', 100), note('c', 't1', 300), note('b', 't1', 200)];
  expect(buildDigest(user(), list, NOW).items).toEqual([{ threadId: 't1', projectId: 'p1', text: 'text a', atMs: 100, count: 3, mention: false }]);
});

test('read notifications are skipped when the oldest one is picked', () => {
  const list = [note('a', 't1', 100, { readAtMs: 500 }), note('b', 't1', 200), note('c', 't1', 300), note('d', 't1', 400, { readAtMs: 500 })];
  expect(buildDigest(user(), list, NOW).items).toMatchObject([{ text: 'text b', atMs: 200, count: 2 }]);
});

test('a thread keeps the place of its oldest unread notification', () => {
  const list = [note('a', 't1', 100), note('b', 't2', 300), note('c', 't1', 500)];
  expect(buildDigest(user(), list, NOW).items.map((item) => [item.threadId, item.atMs])).toEqual([['t2', 300], ['t1', 100]]);
});
