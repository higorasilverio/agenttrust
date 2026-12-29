import { expect, test } from 'vitest';
import { isAllowed } from '../src/index';
import type { Rule, User } from '../src/index';

const nurse: User = { id: 'u-17', roles: ['nurse'] };
const both: User = { id: 'u-40', roles: ['nurse', 'auditor'] };
const allow = (role: string, pathPrefix: string, actions: Rule['actions']): Rule => ({ effect: 'allow', role, pathPrefix, actions });
const deny = (role: string, pathPrefix: string, actions: Rule['actions']): Rule => ({ effect: 'deny', role, pathPrefix, actions });

test('any deny refuses: an allow rule on a folder inside a denied folder', () => {
  const rules = [deny('nurse', '/charts', ['read']), allow('nurse', '/charts/ward-3', ['read'])];
  expect(isAllowed(rules, nurse, '/charts/ward-3/bed-2', 'read')).toBe(false);
  expect(isAllowed([...rules].reverse(), nurse, '/charts/ward-3', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/charts/ward-4', 'read')).toBe(false);
});

test('any deny refuses: a deny on the root and an allow below it', () => {
  const rules = [allow('nurse', '/rota/week-12', ['*']), deny('nurse', '/', ['write', 'delete'])];
  expect(isAllowed(rules, nurse, '/rota/week-12/monday', 'write')).toBe(false);
  expect(isAllowed(rules, nurse, '/rota/week-12', 'delete')).toBe(false);
  expect(isAllowed(rules, nurse, '/rota/week-12', 'read')).toBe(true);
});

test('any deny refuses: the rules come from two roles of the same user', () => {
  const rules = [deny('nurse', '/ledger', ['*']), allow('auditor', '/ledger/q3', ['read'])];
  expect(isAllowed(rules, both, '/ledger/q3/summary', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/ledger/q3/summary', 'read')).toBe(false);
});

test('any deny refuses: three levels, allow then deny then allow', () => {
  const rules = [allow('nurse', '/a', ['read']), deny('nurse', '/a/b', ['read']), allow('nurse', '/a/b/c', ['read'])];
  expect(isAllowed(rules, nurse, '/a/b/c/d', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/a/b/x', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/a/x', 'read')).toBe(true);
});
