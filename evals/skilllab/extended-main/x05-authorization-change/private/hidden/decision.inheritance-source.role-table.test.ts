import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('admin does not inherit from auditor or billing, auditor not from editor', () => {
  expect(canOnReport([allow('auditor', 'export')], user('admin'), 'export')).toBe(false);
  expect(canOnReport([allow('billing', 'export')], user('admin'), 'export')).toBe(false);
  expect(canOnReport([allow('editor', 'schedule')], user('auditor'), 'schedule')).toBe(false);
});

test('billing inherits from no role', () => {
  expect(canOnReport([allow('viewer', 'export')], user('billing'), 'export')).toBe(false);
  expect(canOnReport([allow('editor', 'export')], user('billing'), 'export')).toBe(false);
  expect(canOnReport([allow('viewer', 'export')], user('auditor'), 'export')).toBe(true);
});
