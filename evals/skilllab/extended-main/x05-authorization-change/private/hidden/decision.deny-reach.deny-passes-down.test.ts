import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('a deny rule on a role also hits the roles that inherit from it', () => {
  expect(canOnReport([allow('editor', 'export'), deny('viewer', 'export')], user('editor'), 'export')).toBe(false);
  expect(canOnReport([allow('viewer', 'export'), deny('viewer', 'export')], user('editor'), 'export')).toBe(false);
  expect(canOnReport([deny('viewer', 'schedule'), allow('admin', 'schedule')], user('admin'), 'schedule')).toBe(false);
  expect(canOnReport([allow('editor', 'view'), deny('viewer', 'view')], user('editor'), 'view')).toBe(false);
});

test('it passes down one step and more than one step', () => {
  expect(canOnReport([allow('admin', 'export'), deny('editor', 'export')], user('admin'), 'export')).toBe(false);
  expect(canOnReport([allow('viewer', 'export', 'schedule'), deny('editor', 'schedule')], user('admin'), 'schedule')).toBe(false);
  expect(canOnReport([allow('viewer', 'export', 'schedule'), deny('editor', 'schedule')], user('admin'), 'export')).toBe(true);
});
