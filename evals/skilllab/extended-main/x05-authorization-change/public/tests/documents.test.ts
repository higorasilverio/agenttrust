import { expect, test } from 'vitest';
import { canOnDocument, describeRule, isKnownRole, sortRolesForConsole } from '../src/index';

const user = (...roles: string[]) => ({ id: 'u_1', roles });

test('a role can do what the role it inherits from can do', () => {
  expect(canOnDocument(user('viewer'), 'read')).toBe(true);
  expect(canOnDocument(user('editor'), 'read')).toBe(true);
  expect(canOnDocument(user('admin'), 'edit')).toBe(true);
  expect(canOnDocument(user('admin'), 'read')).toBe(true);
  expect(canOnDocument(user('viewer'), 'edit')).toBe(false);
});

test('a role inherits only along its own line', () => {
  expect(canOnDocument(user('auditor'), 'history')).toBe(true);
  expect(canOnDocument(user('auditor'), 'read')).toBe(true);
  expect(canOnDocument(user('auditor'), 'edit')).toBe(false);
  expect(canOnDocument(user('admin'), 'history')).toBe(false);
  expect(canOnDocument(user('billing'), 'read')).toBe(false);
});

test('role names of other products are skipped', () => {
  expect(isKnownRole('crm-agent')).toBe(false);
  expect(canOnDocument(user('crm-agent'), 'read')).toBe(false);
  expect(canOnDocument(user('crm-agent', 'viewer'), 'read')).toBe(true);
});

test('the console sorts roles by rank, highest first', () => {
  expect(sortRolesForConsole(['viewer', 'admin', 'crm-agent', 'billing'])).toEqual(['admin', 'billing', 'viewer']);
});

test('describeRule writes one line', () => {
  expect(describeRule({ effect: 'deny', role: 'viewer', actions: ['export', 'schedule'] })).toBe('deny viewer: export, schedule');
});
