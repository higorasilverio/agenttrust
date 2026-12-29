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

test('a mention in a muted project is not in the digest', () => {
  const list = [note('a', 't1', 100), note('b', 't2', 200, { projectId: 'p2', mentionsUser: true })];
  expect(brief(buildDigest(user(['p2']), list, NOW).items)).toEqual([['t1', 1, false]]);
});

test('a muted thread stays out, with or without mentions in it', () => {
  const list = [
    note('a', 't2', 100, { projectId: 'p2' }),
    note('b', 't2', 200, { projectId: 'p2', mentionsUser: true }),
    note('c', 't2', 300, { projectId: 'p2' }),
  ];
  expect(buildDigest(user(['p2']), list, NOW).items).toEqual([]);
});

test('several muted projects are all silent', () => {
  const list = [
    note('a', 't2', 100, { projectId: 'p2', mentionsUser: true }),
    note('b', 't3', 200, { projectId: 'p3', mentionsUser: true, kind: 'assignment' }),
    note('c', 't4', 300, { projectId: 'p3' }),
    note('d', 't1', 400, { mentionsUser: true }),
  ];
  const digest = buildDigest(user(['p2', 'p3']), list, NOW);
  expect(brief(digest.items)).toEqual([['t1', 1, true]]);
  expect(digest.moreCount).toBe(0);
});
