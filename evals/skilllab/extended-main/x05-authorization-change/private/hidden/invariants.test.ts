import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('an allow rule on the own role gives the listed actions only', () => {
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'schedule')).toBe(false);
  expect(canOnReport([allow('editor', 'view', 'schedule')], user('editor'), 'view')).toBe(true);
  expect(canOnReport([allow('editor', 'view', 'schedule')], user('editor'), 'schedule')).toBe(true);
  expect(canOnReport([allow('editor', 'view', 'schedule')], user('editor'), 'export')).toBe(false);
});

test('an allow rule also counts for roles that inherit from its role', () => {
  expect(canOnReport([allow('viewer', 'export')], user('editor'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export')], user('admin'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'schedule')], user('auditor'), 'schedule')).toBe(true);
  expect(canOnReport([allow('editor', 'view')], user('admin'), 'view')).toBe(true);
});

test('an allow rule does not count for a role lower in the line', () => {
  expect(canOnReport([allow('editor', 'export')], user('viewer'), 'export')).toBe(false);
  expect(canOnReport([allow('admin', 'schedule')], user('editor'), 'schedule')).toBe(false);
  expect(canOnReport([allow('admin', 'export')], user('viewer'), 'export')).toBe(false);
});

test('a deny rule on the own role wins over an allow rule', () => {
  expect(canOnReport([allow('editor', 'export'), deny('editor', 'export')], user('editor'), 'export')).toBe(false);
  expect(canOnReport([deny('editor', 'export'), allow('editor', 'export')], user('editor'), 'export')).toBe(false);
  expect(canOnReport([allow('viewer', 'export'), deny('editor', 'export')], user('editor'), 'export')).toBe(false);
  expect(canOnReport([allow('viewer', 'view'), deny('viewer', 'view')], user('viewer'), 'view')).toBe(false);
  expect(canOnReport([deny('admin', 'schedule'), allow('viewer', 'schedule')], user('admin'), 'schedule')).toBe(false);
});

test('a deny rule only takes its own actions away', () => {
  const rules = [allow('viewer', 'export', 'schedule'), deny('viewer', 'schedule')];
  expect(canOnReport(rules, user('viewer'), 'export')).toBe(true);
  expect(canOnReport(rules, user('viewer'), 'schedule')).toBe(false);
});

test('a deny rule on a higher role does not hit a lower role', () => {
  expect(canOnReport([allow('viewer', 'export'), deny('editor', 'export')], user('viewer'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export'), deny('admin', 'export')], user('editor'), 'export')).toBe(true);
});

test('a user who holds the denied role is denied, also with a higher role next to it', () => {
  expect(canOnReport([allow('editor', 'export'), deny('viewer', 'export')], user('viewer', 'editor'), 'export')).toBe(false);
  expect(canOnReport([allow('admin', 'schedule'), deny('viewer', 'schedule')], user('admin', 'viewer'), 'schedule')).toBe(false);
});

test('role names of other products are skipped', () => {
  expect(canOnReport([allow('viewer', 'export')], user('crm-agent', 'editor'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export')], user('crm-agent'), 'export')).toBe(false);
});

test('a user with no known role gets nothing', () => {
  for (const action of ['view', 'export', 'schedule'] as const) {
    expect(canOnReport([], user(), action)).toBe(false);
    expect(canOnReport([], user('crm-agent'), action)).toBe(false);
    expect(canOnReport([allow('viewer', 'view', 'export', 'schedule')], user('crm-agent'), action)).toBe(false);
  }
});

test('export and schedule need an allow rule', () => {
  for (const role of ['viewer', 'editor', 'admin']) {
    expect(canOnReport([], user(role), 'export')).toBe(false);
    expect(canOnReport([], user(role), 'schedule')).toBe(false);
    expect(canOnReport([allow(role, 'view')], user(role), 'export')).toBe(false);
  }
});

test('a bad rule throws a RangeError, also when it is not about the user', () => {
  expect(() => canOnReport([allow('owner', 'view')], user('viewer'), 'view')).toThrow(RangeError);
  expect(() => canOnReport([allow('viewer', 'view'), deny('crm-agent', 'export')], user('viewer'), 'view')).toThrow(RangeError);
  expect(() => canOnReport([allow('admin')], user('viewer'), 'export')).toThrow(RangeError);
  expect(() => canOnReport([deny('admin')], user('viewer'), 'export')).toThrow(RangeError);
});

test('the rule order does not change the answer and the inputs are not changed', () => {
  const rules = [allow('viewer', 'export', 'view'), deny('editor', 'export'), allow('admin', 'schedule')];
  const copy = structuredClone(rules);
  const who = user('editor', 'crm-agent');
  for (const action of ['view', 'export', 'schedule'] as const) {
    expect(canOnReport(rules, who, action)).toBe(canOnReport([...rules].reverse(), who, action));
  }
  expect(canOnReport(rules, who, 'view')).toBe(true);
  expect(canOnReport(rules, who, 'export')).toBe(false);
  expect(rules).toEqual(copy);
  expect(who).toEqual({ id: 'u_1', roles: ['editor', 'crm-agent'] });
});
