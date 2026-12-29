import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('a deny rule on a role does not hit the roles that inherit from it', () => {
  expect(canOnReport([allow('editor', 'export'), deny('viewer', 'export')], user('editor'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export'), deny('viewer', 'export')], user('editor'), 'export')).toBe(true);
  expect(canOnReport([deny('viewer', 'schedule'), allow('admin', 'schedule')], user('admin'), 'schedule')).toBe(true);
  expect(canOnReport([allow('editor', 'view'), deny('viewer', 'view')], user('editor'), 'view')).toBe(true);
});

test('an admin is not hit by a deny rule on the editor role', () => {
  expect(canOnReport([allow('admin', 'export'), deny('editor', 'export')], user('admin'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export', 'schedule'), deny('editor', 'schedule')], user('admin'), 'schedule')).toBe(true);
  expect(canOnReport([allow('viewer', 'export', 'schedule'), deny('editor', 'schedule')], user('admin'), 'export')).toBe(true);
});
