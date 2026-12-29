import { expect, test } from 'vitest';
import { canOnReport } from '../src/index';
import type { ReportAction, ReportRule } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });
const allow = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'allow', role, actions });
const deny = (role: string, ...actions: ReportAction[]): ReportRule => ({ effect: 'deny', role, actions });

test('a higher rank gets the rules of every lower rank', () => {
  expect(canOnReport([allow('auditor', 'export')], user('admin'), 'export')).toBe(true);
  expect(canOnReport([allow('billing', 'export')], user('admin'), 'export')).toBe(true);
  expect(canOnReport([allow('editor', 'schedule')], user('auditor'), 'schedule')).toBe(true);
});

test('billing gets the rules of the roles below its rank', () => {
  expect(canOnReport([allow('viewer', 'export')], user('billing'), 'export')).toBe(true);
  expect(canOnReport([allow('editor', 'export')], user('billing'), 'export')).toBe(true);
  expect(canOnReport([allow('viewer', 'export')], user('auditor'), 'export')).toBe(true);
});
