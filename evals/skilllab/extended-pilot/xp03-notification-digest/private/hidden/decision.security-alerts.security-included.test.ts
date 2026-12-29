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

test('a security alert is in the digest like any other notification', () => {
  const list = [note('a', 't1', 100), note('b', 't2', 200, { kind: 'security' })];
  expect(brief(buildDigest(user(), list, NOW).items)).toEqual([['t2', 1, false], ['t1', 1, false]]);
  expect(buildDigest(user(), [note('b', 't2', 200, { kind: 'security' })], NOW).items).toHaveLength(1);
});

test('a security alert adds to the count and to the mention flag', () => {
  const list = [note('a', 't1', 100, { kind: 'security', mentionsUser: true }), note('b', 't1', 200)];
  expect(buildDigest(user(), list, NOW).items).toMatchObject([{ threadId: 't1', count: 2, mention: true }]);
});

test('security alerts take room in the digest', () => {
  const alerts = Array.from({ length: 4 }, (_, i) => note(`s${i}`, `s${i}`, 5000 + i, { kind: 'security' }));
  const others = Array.from({ length: 9 }, (_, i) => note(`n${i}`, `t${i}`, 1000 + i, { kind: i % 2 === 0 ? 'status' : 'assignment' }));
  const digest = buildDigest(user(), [...alerts, ...others], NOW);
  expect(digest.items.map((item) => item.threadId)).toEqual(['s3', 's2', 's1', 's0', 't8', 't7', 't6', 't5', 't4', 't3']);
  expect(digest.moreCount).toBe(3);
});
