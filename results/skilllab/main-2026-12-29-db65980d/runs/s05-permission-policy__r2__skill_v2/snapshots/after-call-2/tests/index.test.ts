import { describe, expect, it } from 'vitest';
import { isAllowed, type Rule } from '../src/index';

const user = { id: 'u1', roles: ['dev', 'ops'] };
const allow = (pathPrefix: string, role = 'dev', actions: Rule['actions'] = ['read']): Rule =>
  ({ effect: 'allow', role, pathPrefix, actions });
const deny = (pathPrefix: string, role = 'dev', actions: Rule['actions'] = ['read']): Rule =>
  ({ effect: 'deny', role, pathPrefix, actions });

/** Checks the rules in both orders, as position must not matter. */
function check(rules: Rule[], path: string, expected: boolean): void {
  expect(isAllowed(rules, user, path, 'read')).toBe(expected);
  expect(isAllowed([...rules].reverse(), user, path, 'read')).toBe(expected);
}

describe('isAllowed matching', () => {
  it('refuses when no rule matches', () => {
    check([], '/docs', false);
    check([allow('/docs', 'admin')], '/docs', false);
    check([allow('/docs', 'dev', ['write'])], '/docs', false);
  });

  it('matches whole, case-sensitive segments', () => {
    check([allow('/docs')], '/docs', true);
    check([allow('/docs')], '/docs/a.txt', true);
    check([allow('/docs')], '/docs-old', false);
    check([allow('/docs')], '/Docs', false);
    check([allow('/docs')], '/', false);
    check([allow('/')], '/', true);
    check([allow('/')], '/any/thing', true);
  });

  it('treats "*" as every action', () => {
    for (const action of ['read', 'write', 'delete'] as const) {
      expect(isAllowed([allow('/', 'dev', ['*'])], user, '/a', action)).toBe(true);
    }
  });
});

describe('isAllowed deny precedence', () => {
  it('refuses with only deny rules', () => {
    check([deny('/docs')], '/docs', false);
  });

  it('lets a deny win on the same prefix', () => {
    check([allow('/docs'), deny('/docs')], '/docs/a', false);
  });

  it('lets a deny win over a deeper allow', () => {
    check([deny('/docs'), allow('/docs/public')], '/docs/public/a.txt', false);
  });

  it('lets a deeper deny win over a shallower allow', () => {
    const rules = [allow('/docs'), deny('/docs/secret')];
    check(rules, '/docs/secret/a', false);
    check(rules, '/docs/a', true);
  });

  it('lets a deny win across roles and with "*"', () => {
    check([allow('/docs/x', 'ops'), deny('/', 'dev', ['*'])], '/docs/x', false);
  });

  it('ignores a deny that does not match', () => {
    check([allow('/docs'), deny('/docs', 'admin'), deny('/docs', 'dev', ['write'])], '/docs', true);
  });
});

describe('isAllowed validation', () => {
  it.each(['', 'docs', '/docs/', '//'])('rejects path %j', (bad) => {
    expect(() => isAllowed([], user, bad, 'read')).toThrow(RangeError);
    expect(() => isAllowed([allow(bad, 'admin')], user, '/a', 'read')).toThrow(RangeError);
  });

  it('rejects a rule without actions, even when it does not match', () => {
    const rules = [deny('/'), allow('/x', 'admin', [])];
    expect(() => isAllowed(rules, user, '/a', 'read')).toThrow(RangeError);
  });
});
