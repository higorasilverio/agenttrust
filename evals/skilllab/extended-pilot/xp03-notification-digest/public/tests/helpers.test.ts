import { expect, test } from 'vitest';
import { IMMEDIATE_KINDS, digestSubject, isMuted, kindLabel } from '../src/index';
import type { User } from '../src/index';

const user: User = { id: 'u1', email: 'ana@example.com', mutedProjects: ['p7'], locale: 'en' };

test('isMuted knows the muted projects of a user', () => {
  expect(isMuted(user, 'p7')).toBe(true);
  expect(isMuted(user, 'p1')).toBe(false);
});

test('security is the only kind that is sent at once', () => {
  expect(IMMEDIATE_KINDS).toEqual(['security']);
});

test('kindLabel gives a label for every kind', () => {
  expect(kindLabel('assignment')).toBe('Assigned to you');
  expect(kindLabel('security')).toBe('Security alert');
});

test('digestSubject counts all items', () => {
  expect(digestSubject(0, 0)).toBe('Nothing new today');
  expect(digestSubject(1, 0)).toBe('1 update for you');
  expect(digestSubject(10, 4)).toBe('14 updates for you');
});
