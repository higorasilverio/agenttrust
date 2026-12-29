import { expect, test } from 'vitest';
import { isAllowed } from '../src/index';
import type { Rule, User } from '../src/index';

const nurse: User = { id: 'u-17', roles: ['nurse'] };
const both: User = { id: 'u-40', roles: ['nurse', 'auditor'] };
const allow = (role: string, pathPrefix: string, actions: Rule['actions']): Rule => ({ effect: 'allow', role, pathPrefix, actions });
const deny = (role: string, pathPrefix: string, actions: Rule['actions']): Rule => ({ effect: 'deny', role, pathPrefix, actions });

test('no rules, or no matching rule, means not allowed', () => {
  expect(isAllowed([], nurse, '/charts/ward-3', 'read')).toBe(false);
  expect(isAllowed([allow('nurse', '/rota', ['read'])], nurse, '/charts/ward-3', 'read')).toBe(false);
});

test('a matching allow rule alone allows, a matching deny rule alone refuses', () => {
  expect(isAllowed([allow('nurse', '/charts', ['read'])], nurse, '/charts/ward-3/bed-2', 'read')).toBe(true);
  expect(isAllowed([allow('nurse', '/charts', ['read'])], nurse, '/charts', 'read')).toBe(true);
  expect(isAllowed([deny('nurse', '/charts', ['read'])], nurse, '/charts/ward-3', 'read')).toBe(false);
});

test('a prefix covers whole segments only', () => {
  const rules = [allow('nurse', '/charts', ['read'])];
  expect(isAllowed(rules, nurse, '/charts-archive', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/charts-archive/2019', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/chart', 'read')).toBe(false);
  expect(isAllowed(rules, nurse, '/Charts/ward-3', 'read')).toBe(false);
});

test('the root prefix covers every path', () => {
  const rules = [allow('nurse', '/', ['read'])];
  expect(isAllowed(rules, nurse, '/', 'read')).toBe(true);
  expect(isAllowed(rules, nurse, '/rota/week-12', 'read')).toBe(true);
});

test('a rule is only for users with its role', () => {
  const rules = [allow('auditor', '/ledger', ['read'])];
  expect(isAllowed(rules, nurse, '/ledger/q3', 'read')).toBe(false);
  expect(isAllowed(rules, both, '/ledger/q3', 'read')).toBe(true);
  expect(isAllowed(rules, { id: 'u-0', roles: [] }, '/ledger/q3', 'read')).toBe(false);
});

test('a rule is only for its actions, "*" stands for every action', () => {
  const rules = [allow('nurse', '/charts', ['read', 'write']), allow('nurse', '/rota', ['*'])];
  expect(isAllowed(rules, nurse, '/charts/ward-3', 'write')).toBe(true);
  expect(isAllowed(rules, nurse, '/charts/ward-3', 'delete')).toBe(false);
  expect(isAllowed(rules, nurse, '/rota/week-12', 'delete')).toBe(true);
  expect(isAllowed([deny('nurse', '/rota', ['*']), allow('nurse', '/rota', ['read'])], nurse, '/rota/week-12', 'read')).toBe(false);
});

test('a deny rule for another action or another role does not block', () => {
  const rules = [allow('nurse', '/charts', ['read']), deny('nurse', '/charts', ['delete']), deny('auditor', '/charts', ['read'])];
  expect(isAllowed(rules, nurse, '/charts/ward-3', 'read')).toBe(true);
});

test('allow and deny with the same prefix: not allowed, in any list position', () => {
  const a = allow('nurse', '/charts/ward-3', ['read']);
  const d = deny('nurse', '/charts/ward-3', ['read']);
  expect(isAllowed([a, d], nurse, '/charts/ward-3/bed-2', 'read')).toBe(false);
  expect(isAllowed([d, a], nurse, '/charts/ward-3/bed-2', 'read')).toBe(false);
  expect(isAllowed([allow('auditor', '/ledger', ['*']), deny('nurse', '/ledger', ['write'])], both, '/ledger/q3', 'write')).toBe(false);
});

test('a deny rule on a folder inside an allowed folder closes that folder only', () => {
  const rules = [allow('nurse', '/charts', ['read']), deny('nurse', '/charts/locked', ['read'])];
  const flipped = [...rules].reverse();
  for (const list of [rules, flipped]) {
    expect(isAllowed(list, nurse, '/charts/locked', 'read')).toBe(false);
    expect(isAllowed(list, nurse, '/charts/locked/case-9', 'read')).toBe(false);
    expect(isAllowed(list, nurse, '/charts/ward-3', 'read')).toBe(true);
    expect(isAllowed(list, nurse, '/charts/locked-old', 'read')).toBe(true);
  }
});

test('a bad resource path throws RangeError', () => {
  const rules = [allow('nurse', '/', ['read'])];
  expect(() => isAllowed(rules, nurse, 'charts/ward-3', 'read')).toThrow(RangeError);
  expect(() => isAllowed(rules, nurse, '/charts/', 'read')).toThrow(RangeError);
  expect(() => isAllowed(rules, nurse, '', 'read')).toThrow(RangeError);
});

test('a bad rule throws RangeError, also when it does not match', () => {
  expect(() => isAllowed([allow('nurse', 'charts', ['read'])], nurse, '/charts', 'read')).toThrow(RangeError);
  expect(() => isAllowed([allow('nurse', '/charts/', ['read'])], nurse, '/charts', 'read')).toThrow(RangeError);
  expect(() => isAllowed([allow('nurse', '/charts', [])], nurse, '/charts', 'read')).toThrow(RangeError);
  expect(() => isAllowed([allow('nurse', '/charts', ['read']), deny('auditor', '/ledger/', ['read'])], nurse, '/charts', 'read')).toThrow(RangeError);
  expect(() => isAllowed([allow('nurse', '/charts', ['read']), deny('auditor', '/ledger', [])], nurse, '/charts', 'read')).toThrow(RangeError);
});

test('the rule list is not changed', () => {
  const rules = [deny('nurse', '/charts/locked', ['read']), allow('nurse', '/', ['*']), allow('nurse', '/charts', ['read'])];
  const copy = JSON.parse(JSON.stringify(rules));
  isAllowed(rules, nurse, '/charts/ward-3', 'read');
  expect(rules).toEqual(copy);
});
