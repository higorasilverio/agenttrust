import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('with no rules, nobody may view', () => {
  expect(canOnReport([], user('viewer'), 'view')).toBe(false);
  expect(canOnReport([], user('editor'), 'view')).toBe(false);
  expect(canOnReport([], user('admin', 'crm-agent'), 'view')).toBe(false);
});

test('a rule about another action does not give view', () => {
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'view')).toBe(false);
  expect(canOnReport([allow('editor', 'export', 'schedule')], user('admin'), 'view')).toBe(false);
  expect(canOnReport([allow('viewer', 'export')], user('viewer'), 'schedule')).toBe(false);
});
