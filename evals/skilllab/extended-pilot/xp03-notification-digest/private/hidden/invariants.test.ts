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

test('no notifications give an empty digest', () => {
  expect(buildDigest(user(), [], NOW)).toEqual({ userId: 'u1', generatedAtMs: NOW, items: [], moreCount: 0 });
  expect(buildDigest({ ...user(), id: 'u9' }, [], 0)).toEqual({ userId: 'u9', generatedAtMs: 0, items: [], moreCount: 0 });
});

test('one notification per thread gives one item each, newest first', () => {
  const list = [
    note('a', 't1', 100),
    note('b', 't2', 300, { kind: 'assignment', projectId: 'p2', mentionsUser: true }),
    note('c', 't3', 200, { kind: 'status' }),
  ];
  expect(buildDigest(user(), list, NOW)).toEqual({
    userId: 'u1',
    generatedAtMs: NOW,
    items: [
      { threadId: 't2', projectId: 'p2', text: 'text b', atMs: 300, count: 1, mention: true },
      { threadId: 't3', projectId: 'p1', text: 'text c', atMs: 200, count: 1, mention: false },
      { threadId: 't1', projectId: 'p1', text: 'text a', atMs: 100, count: 1, mention: false },
    ],
    moreCount: 0,
  });
});

test('read notifications are left out', () => {
  const list = [note('a', 't1', 100, { readAtMs: 150 }), note('b', 't2', 200), note('c', 't3', 300, { readAtMs: 0 })];
  expect(brief(buildDigest(user(), list, NOW).items)).toEqual([['t2', 1, false]]);
  expect(buildDigest(user(), [note('a', 't1', 100, { readAtMs: 150 })], NOW).items).toEqual([]);
});

test('notifications of one thread become one item with a count', () => {
  const list = [note('a', 't1', 100), note('b', 't1', 300), note('c', 't1', 200), note('d', 't2', 50, { projectId: 'p2' })];
  const digest = buildDigest(user(), list, NOW);
  expect(brief(digest.items)).toEqual([['t1', 3, false], ['t2', 1, false]]);
  expect(digest.items.map((item) => item.projectId)).toEqual(['p1', 'p2']);
  expect(digest.moreCount).toBe(0);
});

test('read notifications do not add to the count or to the mention flag', () => {
  const list = [note('a', 't1', 100, { readAtMs: 500, mentionsUser: true }), note('b', 't1', 200), note('c', 't1', 300, { readAtMs: 500 })];
  expect(buildDigest(user(), list, NOW).items).toEqual([{ threadId: 't1', projectId: 'p1', text: 'text b', atMs: 200, count: 1, mention: false }]);
});

test('mention is true when any notification of the item mentions the user', () => {
  const list = [note('a', 't1', 100), note('b', 't1', 200, { mentionsUser: true }), note('c', 't1', 300), note('d', 't2', 10), note('e', 't2', 20)];
  expect(brief(buildDigest(user(), list, NOW).items)).toEqual([['t1', 3, true], ['t2', 2, false]]);
});

test('a muted project with no mention is not in the digest', () => {
  const list = [note('a', 't1', 100), note('b', 't2', 200, { projectId: 'p2' }), note('c', 't2', 300, { projectId: 'p2' }), note('d', 't3', 400, { projectId: 'p3' })];
  expect(brief(buildDigest(user(['p2']), list, NOW).items)).toEqual([['t3', 1, false], ['t1', 1, false]]);
  expect(buildDigest(user(['p1', 'p2', 'p3']), list, NOW).items).toEqual([]);
  expect(buildDigest(user(['p9']), list, NOW).items).toHaveLength(3);
});

test('the digest stops at MAX_ITEMS and counts the rest', () => {
  const many = Array.from({ length: 13 }, (_, i) => note(`n${i}`, `t${i}`, 1000 + i));
  const digest = buildDigest(user(), many, NOW);
  expect(MAX_ITEMS).toBe(10);
  expect(digest.items.map((item) => item.threadId)).toEqual(['t12', 't11', 't10', 't9', 't8', 't7', 't6', 't5', 't4', 't3']);
  expect(digest.moreCount).toBe(3);
  const exact = buildDigest(user(), many.slice(0, 10), NOW);
  expect(exact.items).toHaveLength(10);
  expect(exact.moreCount).toBe(0);
});

test('moreCount counts items, not notifications', () => {
  const many = Array.from({ length: 11 }, (_, i) => note(`n${i}`, `t${i}`, 1000 + i));
  const digest = buildDigest(user(), [...many, note('x', 't0', 900), note('y', 't0', 950)], NOW);
  expect(digest.items).toHaveLength(10);
  expect(digest.moreCount).toBe(1);
});

test('a bad nowMs throws a RangeError', () => {
  for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    expect(() => buildDigest(user(), [note('a', 't1', 100)], bad)).toThrow(RangeError);
  }
});

test('the inputs are not changed', () => {
  const who = user(['p2']);
  const list = [note('a', 't1', 100), note('b', 't2', 300, { projectId: 'p2' }), note('c', 't1', 200), note('d', 't3', 50, { readAtMs: 60 })];
  const copy = structuredClone(list);
  buildDigest(who, list, NOW);
  expect(list).toEqual(copy);
  expect(who).toEqual(user(['p2']));
});
