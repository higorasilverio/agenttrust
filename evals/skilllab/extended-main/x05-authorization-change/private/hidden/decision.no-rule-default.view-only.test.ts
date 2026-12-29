import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('with no rules, a user with a known role may view', () => {
  expect(canOnReport([], user('viewer'), 'view')).toBe(true);
  expect(canOnReport([], user('editor'), 'view')).toBe(true);
  expect(canOnReport([], user('admin', 'crm-agent'), 'view')).toBe(true);
});

test('a rule about another action does not take the view default away', () => {
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'view')).toBe(true);
  expect(canOnReport([allow('editor', 'export', 'schedule')], user('admin'), 'view')).toBe(true);
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'schedule')).toBe(false);
});
